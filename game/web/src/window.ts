import {
  ABI_VERSION, HEADER_WORDS, HEADER_BYTES, MAX_EDIT_BYTES, EV,
  FLAG_RING, FLAG_QUIT, FLAG_HAS_FOCUS_VALUE, FLAG_MODAL, SURFACE_VISIBLE, SURFACE_OVERLAY, CTRL_OVERLAY,
  HEADER, STRIDE, A11Y, SURFACE, decodeWakeup,
} from './abi.ts'
import { readRuns } from './render/text.ts'
import { formatTrap } from './trap.ts'
// before map/keys.ts: the party window must get the keys first
import { create_party } from './party/create_party.ts'
import { update_stage } from './stage.ts'
import { update_map } from './map/update_map.ts'
import type { MapGame } from './map/types.ts'
import { update_icons } from './icons.ts'
import { AVATARS, createCloudSync, toggle_fullscreen, type CloudSync } from './account.ts'
import { open_save_slot } from './save/save_slot.ts'
import type { Words } from './save/types.ts'
import { change_settings, get_settings, play, watch_settings } from './audio.ts'
import { get_zoom, set_zoom } from './zoom.ts'
import type { Control, Frame, GameExports, SurfaceSlot } from './types.ts'

export { ABI_VERSION, HEADER_WORDS, MAX_EDIT_BYTES }

// one buffer in the memory of the game. readFn is null for the one we write into
interface Plane {
  stride: number
  readFn: ((handle: bigint, ptr: number, cap: number) => number) | null
  ptr: number
  cap: number
}
export type GameWindow = Awaited<ReturnType<typeof openWindow>>

const EMPTY_U8 = new Uint8Array(0)
const MAX_I32 = 0x7fffffff
const MAX_U64 = 0xffffffffffffffffn
const MAX_U64_MS = Number(MAX_U64) / 1e6
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const encoder = new TextEncoder()

// Converts milliseconds to a non-negative u64 nanosecond timestamp.
// Non-finite (`NaN`, `±Infinity`) and non-positive values clamp to `0n` instead of wrapping.
function msToNs(now: number) {
  if (typeof now !== 'number' || !Number.isFinite(now) || now <= 0) return 0n
  if (now >= MAX_U64_MS) return MAX_U64
  const ns = BigInt(Math.round(now * 1e6))
  return ns <= 0n ? 0n : ns > MAX_U64 ? MAX_U64 : ns
}

function toBasisU64(basis: bigint | number | undefined | null, fallback: bigint) {
  if (basis === undefined || basis === null) return fallback
  if (typeof basis === 'bigint') {
    if (basis < 0n || basis > MAX_U64) throw RangeError(`Invalid edit basis (${basis})`)
    return basis
  }
  if (typeof basis === 'number' && Number.isSafeInteger(basis) && basis >= 0) return BigInt(basis)
  throw RangeError(`Invalid edit basis (${basis})`)
}

// The control names, ordering, values and clipped positions all come from Blood.
// Every plane buffer grows lazily on demand via `blood_alloc` / `blood_free` so no
// fixed item cap exists and unused planes allocate nothing.
// the same as hash_bytes in site/server.ts. '' where the browser cannot count it (http from another computer)
async function read_wasm_version(source: Response | BufferSource) {
  if (!globalThis.crypto?.subtle) return ''
  const bytes = source instanceof Response ? await source.clone().arrayBuffer() : source
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest.subarray(0, 8), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function openWindow(source: Response | BufferSource, width: number, height: number, reduced: boolean, onSync: (() => unknown) | null = null) {
  // before the source is used up
  const wasm_version = read_wasm_version(source).catch(() => '')
  let compiled: WebAssembly.WebAssemblyInstantiatedSource
  if (typeof Response !== 'undefined' && source instanceof Response) {
    if (typeof WebAssembly.instantiateStreaming === 'function') {
      try {
        compiled = await WebAssembly.instantiateStreaming(source.clone(), {})
      } catch {
        compiled = await WebAssembly.instantiate(await source.arrayBuffer(), {})
      }
    } else {
      compiled = await WebAssembly.instantiate(await source.arrayBuffer(), {})
    }
  } else {
    compiled = await WebAssembly.instantiate(source as BufferSource, {})
  }
  const { module, instance: { exports: e } } = compiled as unknown as { module: WebAssembly.Module; instance: { exports: GameExports } }
  if (WebAssembly.Module.imports(module).length) throw Error('Unexpected imports')
  let dead = false
  let lastFocus = 0n
  let lastFocusRev = 0n

  // Only a genuine Wasm trap (`WebAssembly.RuntimeError`) poisons the instance as dead;
  // JS-side validation or allocation errors leave the surface usable.
  function guard<T>(fn: () => T): T {
    if (dead) throw Error('Blood Wasm surface trapped and must be reopened')
    try {
      return fn()
    } catch (err) {
      if (err instanceof WebAssembly.RuntimeError) {
        dead = true
        throw formatTrap(e, err)
      }
      throw err
    }
  }

  function alloc(bytesLen: number) {
    if (!Number.isSafeInteger(bytesLen) || bytesLen <= 0 || bytesLen > MAX_I32) {
      throw RangeError(`Wasm allocation size exceeds 32-bit limit (${bytesLen} bytes)`)
    }
    const ptr = e.blood_alloc(bytesLen, 16) >>> 0
    if (!ptr) throw Error(`Wasm allocation failed (${bytesLen} bytes)`)
    if (ptr + bytesLen > e.memory.buffer.byteLength) {
      throw RangeError(`Wasm allocation out of bounds (${bytesLen} bytes at ${ptr})`)
    }
    return ptr
  }

  function makePlane(stride: number, readFn: Plane['readFn']): Plane {
    return { stride, readFn, ptr: 0, cap: 0 }
  }

  function ensurePlane(plane: Plane, count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 0xffffffff) {
      throw RangeError(`Invalid plane count (${count})`)
    }
    if (count <= plane.cap) return
    let next = plane.cap > 0 ? plane.cap : 16
    while (next < count) next *= 2
    let bytesLen = next * plane.stride
    if (!Number.isSafeInteger(bytesLen) || bytesLen > MAX_I32) {
      const exact = count * plane.stride
      if (!Number.isSafeInteger(exact) || exact > MAX_I32) {
        throw RangeError(`Plane byte size exceeds 32-bit limit (${count} * ${plane.stride})`)
      }
      next = count
      bytesLen = exact
    }
    if (plane.ptr) {
      e.blood_free(plane.ptr, plane.cap * plane.stride)
      plane.ptr = 0
      plane.cap = 0
    }
    const ptr = alloc(bytesLen)
    plane.ptr = ptr
    plane.cap = next
  }

  // Returns the number of valid items written into `plane.ptr` (in `0..count`).
  // `read_surface_*` copies only when `cap >= n` and returns `n` (or `0` on failure),
  // so `got > plane.cap` means zero items were copied and stale heap bytes must stay hidden.
  function pull(plane: Plane, count: number) {
    if (count === 0) return 0
    ensurePlane(plane, count)
    const got = plane.readFn!(handle, plane.ptr, plane.cap) >>> 0
    if (got > plane.cap) return 0
    return got < count ? got : count
  }

  if (typeof e.__wasm_call_ctors === 'function') guard(() => e.__wasm_call_ctors!())
  const handle = guard(() => e.open_surface(width, height, reduced ? 1 : 0))
  if (!handle) throw Error('Failed to open window')

  // floor zero: keep the hero in localStorage. blood validates the numbers on load,
  // and the game still runs unsaved when storage is blocked.
  // a refused save is kept, see open_save_slot
  const SAVE_CAP = 128
  const FRESH_SAVE = [1, 0, 20, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0]
  let savePtr = 0
  let lastSave = ''
  let loadedWords: Words | null = null
  function readCurrentWords() {
    const n = e.read_surface_save(handle, savePtr, SAVE_CAP) >>> 0
    if (!n) return null
    return [...new Uint32Array(e.memory.buffer, savePtr, n)]
  }
  function isValidWords(words: unknown): words is Words {
    if (!Array.isArray(words) || words.length === 0 || words.length > SAVE_CAP) return false
    for (const w of words) {
      if (typeof w !== 'number' || !Number.isInteger(w) || w < 0 || w > 0xffffffff) return false
    }
    return true
  }
  function loadWords(words: Words) {
    if (dead || !isValidWords(words)) return false
    new Uint32Array(e.memory.buffer, savePtr, words.length).set(words)
    return !!guard(() => e.read_surface_load(handle, savePtr, words.length))
  }
  const saveSlot = open_save_slot({ load: loadWords })
  function loadGame() {
    savePtr = guard(() => alloc(SAVE_CAP * 4))
    loadedWords = saveSlot.start()
    const current = readCurrentWords()
    if (current) lastSave = JSON.stringify(current)
  }
  function applyWords(words: Words) {
    if (!loadWords(words)) return false
    const saved = readCurrentWords()
    if (saved) {
      const text = JSON.stringify(saved)
      loadedWords = saved
      lastSave = text
      saveSlot.write(text)
    }
    onSync?.()
    return true
  }
  let inParty = false
  function saveGame() {
    // while in a party the server owns the hero and saves on each floor and trip end
    if (inParty || cloudSync.isInParty()) return
    const words = readCurrentWords()
    if (!words) return
    const text = JSON.stringify(words)
    if (text === lastSave) return
    loadedWords = words
    lastSave = text
    saveSlot.write(text)
    cloudSync.onSave(words)
  }
  const LOOK_IDS = Object.keys(AVATARS)
  loadGame()

  // the settings window is drawn by blood, the volumes live in audio.ts and the hero in the account
  const LOOK_IDLE = 0, LOOK_SAVING = 1, LOOK_SAVED = 2, LOOK_FAILED = 3
  let lookId: string = LOOK_IDS[0]
  let lookState = LOOK_IDLE
  let hasAccount = false
  let accountName = 'Guest'
  let accountStatus = ''
  // what the settings window can ask for, by its ASK_ number
  const ASKS: ((() => unknown) | null)[] = [null, () => cloudSync.signOut(), () => location.assign('/login'), toggle_fullscreen, () => location.assign('/'), () => location.assign('/settings')]
  // host/start.ts cannot draw again before its first step
  let hasStepped = false
  const percent = (volume: number) => Math.round(volume * 100)
  // same order as read_settings in hero/settings.blood
  function showSettings() {
    if (dead) return
    const { sound, music, is_muted } = get_settings()
    const words = [LOOK_IDS.indexOf(lookId), lookState, hasAccount ? 1 : 0, percent(sound), percent(music), is_muted ? 1 : 0, get_zoom()]
    new Uint32Array(e.memory.buffer, savePtr, words.length).set(words)
    if (!guard(() => e.read_surface_settings_load(handle, savePtr, words.length))) console.error('settings: refused', words)
    const { written } = new TextEncoder().encodeInto(`${accountStatus}\n${accountName}`, new Uint8Array(e.memory.buffer, savePtr, SAVE_CAP * 4))
    if (!guard(() => e.read_surface_account(handle, savePtr, written))) console.error('settings: refused account text')
    if (hasStepped) onSync?.()
  }
  function readSettings() {
    if (!(e.read_surface_settings(handle, savePtr, SAVE_CAP) >>> 0)) return
    const [wanted, sound, music, muted, asked, zoom] = new Uint32Array(e.memory.buffer, savePtr, 6)
    const now = get_settings()
    const is_sound_new = sound !== percent(now.sound)
    if (is_sound_new || music !== percent(now.music) || !!muted !== now.is_muted) {
      change_settings({ sound: sound / 100, music: music / 100, is_muted: !!muted })
      if (is_sound_new) play('hit')
    }
    set_zoom(zoom)
    if (wanted && lookState !== LOOK_SAVING) void saveLook(LOOK_IDS[wanted - 1])
    if (asked) void ASKS[asked]!()
  }
  async function saveLook(id: string) {
    lookState = LOOK_SAVING
    const is_saved = await cloudSync.saveAvatar(id)
    lookState = is_saved ? LOOK_SAVED : LOOK_FAILED
    showSettings()
  }
  watch_settings(showSettings)

  const cloudSync: CloudSync = createCloudSync({
    onProfile: ({ signed_in, user_name, avatar_id }) => {
      accountName = user_name
      hasAccount = signed_in
      lookId = avatar_id
      showSettings()
    },
    onStatus: text => {
      accountStatus = text
      showSettings()
    },
    onRemoteSave: applyWords,
    onFreshHero: () => applyWords(FRESH_SAVE),
    getLocalWords: () => loadedWords ?? readCurrentWords(),
  })
  const STATE_CAP = 1100
  const TEXT_CAP = 1000
  let partyStatePtr = 0
  let partyTextPtr = 0
  function applyPartyState(floats: Float32Array, textBytes: Uint8Array) {
    if (dead) return 0
    partyStatePtr ||= guard(() => alloc(STATE_CAP * 4))
    partyTextPtr ||= guard(() => alloc(TEXT_CAP))
    if (floats.length > STATE_CAP || textBytes.byteLength > TEXT_CAP) return 0
    new Float32Array(e.memory.buffer, partyStatePtr, floats.length).set(floats)
    if (textBytes.byteLength > 0) new Uint8Array(e.memory.buffer, partyTextPtr, textBytes.byteLength).set(textBytes)
    const keys = guard(() => e.read_surface_party_apply(handle, partyStatePtr, floats.length, partyTextPtr, textBytes.byteLength))
    if (keys >= 0 && hasStepped) onSync?.()
    // a window closed or opened with the mouse, the server has to hear it too
    return Math.max(0, keys)
  }
  function walkLocal(x: number, y: number, dx: number, dy: number, ms: number) {
    if (dead) return null
    partyStatePtr ||= guard(() => alloc(STATE_CAP * 4))
    const ok = !!guard(() => e.read_surface_party_walk(handle, x, y, dx, dy, ms, partyStatePtr, 3))
    if (!ok) return null
    return [...new Float32Array(e.memory.buffer, partyStatePtr, 3)]
  }
  const party = create_party({
    account: cloudSync,
    wasm_version,
    save: saveGame,
    apply_state: applyPartyState,
    walk_local: walkLocal,
    on_start: () => {
      inParty = true
      cloudSync.pauseSaves()
    },
    on_rejoin_start: () => {
      inParty = true
      cloudSync.pauseSaves()
    },
    on_other_tab: () => {
      inParty = true
      cloudSync.pauseSaves()
    },
    // until the hero of the account is here nothing moves and nothing is saved: what the game shows is the server's trip
    on_end: async () => {
      if (await cloudSync.reloadFromAccount()) inParty = false
      else location.reload()
    },
  })
  showSettings()
  // image names: hero, town background, this floor's monster, the one from the floor above, this floor's map. borrows the save buffer, which is only used inside one call
  function readArt() {
    const n = e.read_surface_art(handle, savePtr, SAVE_CAP * 4) >>> 0
    return decoder.decode(new Uint8Array(e.memory.buffer, savePtr, n)).split(' ')
  }
  // dungeon calls, see map/types.ts
  // 25 + 8 monsters * 7 + 60 stones * 3 + 4 fighters * 13 props * 5 + 3 helpers * 8 = 545
  const TICK_CAP = 1024
  let tickPtr = 0
  // same bit as in map/rules.ts
  const IS_TOUCH = 32
  const map_game: MapGame = {
    room() {
      const cap = 8192
      const ptr = guard(() => alloc(cap))
      const n = guard(() => e.read_surface_room(handle, ptr, cap)) >>> 0
      const rows = decoder.decode(new Uint8Array(e.memory.buffer, ptr, n)).split('\n')
      e.blood_free(ptr, cap)
      return { cols: rows[0].length, tiles: rows.join('') }
    },
    hero: () => party.watch_hero() ?? cloudSync.getAvatarId(),
    look: i => LOOK_IDS[i],
    look_name(i) {
      const n = e.read_surface_look_name(i, savePtr, SAVE_CAP * 4) >>> 0
      return decoder.decode(new Uint8Array(e.memory.buffer, savePtr, n))
    },
    monsters: () => readArt().slice(2, 4),
    map: () => readArt()[4],
    friend_names: () => party.friend_names(),
    is_party: () => party.is_playing(),
    party_overlays: () => party.overlays(),
    at_gate: () => party.is_asking(),
    tick(dx, dy, actions, ms) {
      if (party.is_playing()) {
        const state = party.tick(dx, dy, actions, ms)
        if (state) return state
      }
      tickPtr ||= guard(() => alloc(TICK_CAP * 4))
      ;[dx, dy] = party.at_gate(dx, dy, ms)
      const wait = cloudSync.isWaiting() || cloudSync.isInParty() || party.is_open() || inParty
      const n = guard(() => e.read_surface_tick(
        handle,
        wait ? 0 : dx,
        wait ? 0 : dy,
        // a touch screen stays one, or its town buttons go away
        wait ? actions & IS_TOUCH : actions,
        wait ? 0 : ms,
        tickPtr,
        TICK_CAP,
      )) >>> 0
      const state = [...new Float32Array(e.memory.buffer, tickPtr, n)]
      // dying: save now, not at the next step, so a reload does not dodge it
      if (!wait && state[13] > 0) saveGame()
      party.see(state)
      return state
    },
    // a tap in the Guild, in pixels of its picture
    walk_to(x, y) {
      if (cloudSync.isWaiting() || party.is_open()) return
      guard(() => e.read_surface_walk_to(handle, x, y))
    },
    sync: () => onSync?.(),
  }

  let headerPtr
  try {
    headerPtr = guard(() => alloc(HEADER_BYTES))
  } catch (err) {
    if (!dead && typeof e.close_surface === 'function') {
      try { e.close_surface(handle) } catch {}
    }
    throw err
  }
  const planes = {
    quads: makePlane(STRIDE.quad, e.read_surface_quads),
    tris: makePlane(STRIDE.tri, e.read_surface_tris),
    icons: makePlane(STRIDE.icon, e.read_surface_icons),
    runs: makePlane(STRIDE.run, e.read_surface_runs),
    glyphs: makePlane(STRIDE.glyph, e.read_surface_glyphs),
    strokes: makePlane(STRIDE.stroke, e.read_surface_strokes),
    images: makePlane(STRIDE.image, e.read_surface_images),
    clips: makePlane(STRIDE.clip, e.read_surface_clips),
    text: makePlane(1, e.read_surface_text),
    controls: makePlane(STRIDE.control, e.read_surface_controls),
    names: makePlane(1, e.read_surface_names),
    surfaces: makePlane(STRIDE.surface, e.read_surface_surfaces),
    input: makePlane(1, null),
  }

  // Zero-copy view directly into Wasm linear memory. Valid only until the next `step()`,
  // `edit()`, or `close()` call, which may reuse the buffer or detach `memory.buffer` on
  // `memory.grow`. Callers keeping bytes across frames must copy with `.slice()`.
  function viewBytes(plane: Plane, count: number) {
    if (count === 0 || !plane.ptr) return EMPTY_U8
    return new Uint8Array(e.memory.buffer, plane.ptr, count * plane.stride)
  }

  function readControls(buffer: ArrayBuffer, count: number, nameBytes: number) {
    const controls: Control[] = []
    for (let i = 0; i < count; i++) {
      const p = planes.controls.ptr + i * STRIDE.control
      const d = new DataView(buffer, p, STRIDE.control)
      const at = d.getUint32(A11Y.labelAt, true), len = d.getUint32(A11Y.labelLen, true)
      const vat = d.getUint32(A11Y.valueAt, true), vlen = d.getUint32(A11Y.valueLen, true)
      if (at + len > nameBytes || vat + vlen > nameBytes) throw Error('Invalid name range')
      const flags = d.getUint8(A11Y.flags)
      controls.push({
        id: d.getBigUint64(A11Y.id, true),
        role: d.getUint8(A11Y.role),
        flags,
        overlay: !!(flags & CTRL_OVERLAY),
        posInSet: d.getUint32(A11Y.posInSet, true),
        setSize: d.getUint32(A11Y.setSize, true),
        value: decoder.decode(new Uint8Array(buffer, planes.names.ptr + vat, vlen)),
        name: decoder.decode(new Uint8Array(buffer, planes.names.ptr + at, len)),
        rect: new Float32Array(buffer, p + A11Y.x, 4).slice(),
      })
    }
    return controls
  }

  function readSurfaces(buffer: ArrayBuffer, count: number) {
    const out: SurfaceSlot[] = []
    for (let i = 0; i < count; i++) {
      const p = planes.surfaces.ptr + i * STRIDE.surface
      const d = new DataView(buffer, p, STRIDE.surface)
      const flags = d.getUint32(SURFACE.flags, true)
      out.push({
        slotId: d.getUint32(SURFACE.slotId, true),
        visible: !!(flags & SURFACE_VISIBLE),
        overlay: !!(flags & SURFACE_OVERLAY),
        rect: [d.getFloat32(SURFACE.x, true), d.getFloat32(SURFACE.y, true), d.getFloat32(SURFACE.w, true), d.getFloat32(SURFACE.h, true)],
        radii: [d.getFloat32(SURFACE.tl, true), d.getFloat32(SURFACE.tr, true), d.getFloat32(SURFACE.br, true), d.getFloat32(SURFACE.bl, true)],
        clip: [d.getFloat32(SURFACE.clipX, true), d.getFloat32(SURFACE.clipY, true), d.getFloat32(SURFACE.clipW, true), d.getFloat32(SURFACE.clipH, true)],
      })
    }
    return out
  }

  return {
    get dead() { return dead },
    edit(now: number, id: bigint, command: number, anchor: number, caret: number, data = '', basis: bigint | number | undefined = undefined) {
      const payload = encoder.encode(data)
      if (payload.length > MAX_EDIT_BYTES) return false
      const nowNs = msToNs(now)
      const basisRev = toBasisU64(basis, id === lastFocus ? lastFocusRev : 0n)
      return guard(() => {
        ensurePlane(planes.input, Math.max(payload.length, 1))
        if (payload.length > 0) new Uint8Array(e.memory.buffer, planes.input.ptr, payload.length).set(payload)
        return !!e.edit_surface(
          handle, id, nowNs, basisRev, command, anchor, caret,
          planes.input.ptr, payload.length,
        )
      })
    },
    close() {
      if (dead) return
      dead = true
      cloudSync.close()
      e.close_surface(handle)
      e.blood_free(headerPtr, HEADER_BYTES)
      e.blood_free(savePtr, SAVE_CAP * 4)
      if (tickPtr) e.blood_free(tickPtr, TICK_CAP * 4)
      if (partyStatePtr) e.blood_free(partyStatePtr, STATE_CAP * 4)
      if (partyTextPtr) e.blood_free(partyTextPtr, TEXT_CAP)
      for (const plane of Object.values(planes)) {
        if (plane.ptr) {
          e.blood_free(plane.ptr, plane.cap * plane.stride)
          plane.ptr = 0
          plane.cap = 0
        }
      }
    },
    // Returns the stepped frame snapshot. Borrowed `Uint8Array` plane views are invalidated
    // (or detached if Wasm linear memory grows) on the next `step()`, `edit()`, or `close()`.
    step(now: number, kind = 0, mods = 0, a = 0, b = 0): Frame {
      const nowNs = msToNs(now)
      const wait = cloudSync.isWaiting()
      const allow = !wait || kind === 0 || kind === EV.resize
      return guard(() => {
        const ok = e.step_surface(
          handle, nowNs, allow ? kind : 0, allow ? mods : 0, allow ? a : 0, allow ? b : 0, headerPtr, HEADER_WORDS,
        )
        if (!ok) throw Error('Surface rejected frame')
        if (!wait) saveGame()
        readSettings()
        hasStepped = true
        const hv = new DataView(e.memory.buffer, headerPtr, HEADER_BYTES)
        const abi = hv.getUint32(HEADER.abi, true)
        if (abi !== ABI_VERSION) throw Error(`Unsupported ui_web ABI version ${abi}`)
        const flags = hv.getUint32(HEADER.flags, true)
        const wantQuads = hv.getUint32(HEADER.quads, true)
        const wantTris = hv.getUint32(HEADER.tris, true)
        const wantIcons = hv.getUint32(HEADER.icons, true)
        const wantRuns = hv.getUint32(HEADER.runs, true)
        const wantGlyphs = hv.getUint32(HEADER.glyphs, true)
        const wantStrokes = hv.getUint32(HEADER.strokes, true)
        const wantImages = hv.getUint32(HEADER.images, true)
        const wantClips = hv.getUint32(HEADER.clips, true)
        const wantText = hv.getUint32(HEADER.textBytes, true)
        const wantCtrl = hv.getUint32(HEADER.controls, true)
        const wantNames = hv.getUint32(HEADER.nameBytes, true)
        const wantSurf = hv.getUint32(HEADER.surfaces, true)
        const focus = hv.getBigUint64(HEADER.focus, true)
        const deadlineNs = hv.getBigUint64(HEADER.deadlineNs, true)
        const anchor = hv.getUint32(HEADER.selectionAnchor, true)
        const caret = hv.getUint32(HEADER.selectionCaret, true)
        const glassLayers = hv.getUint32(HEADER.glassLayers, true)
        const glyphLayers = hv.getUint32(HEADER.glyphLayers, true)
        const focusRev = hv.getBigUint64(HEADER.focusRev, true)
        const hasFocusValue = !(flags & FLAG_QUIT) && !!(flags & FLAG_HAS_FOCUS_VALUE)
        const focusValueAt = hasFocusValue ? hv.getUint32(HEADER.focusValueAt, true) : 0
        const focusValueLen = hasFocusValue ? hv.getUint32(HEADER.focusValueLen, true) : 0

        const nq = pull(planes.quads, wantQuads)
        const nt = pull(planes.tris, wantTris)
        const ni = pull(planes.icons, wantIcons)
        const nr = pull(planes.runs, wantRuns)
        const ng = pull(planes.glyphs, wantGlyphs)
        const ns = pull(planes.strokes, wantStrokes)
        const nim = pull(planes.images, wantImages)
        const nc = pull(planes.clips, wantClips)
        const ntext = pull(planes.text, wantText)
        const nctrl = pull(planes.controls, wantCtrl)
        const nnames = pull(planes.names, wantNames)
        const nsurf = pull(planes.surfaces, wantSurf)

        // Refresh memory.buffer after any blood_alloc that may have called memory.grow.
        const buffer = e.memory.buffer
        const clips = viewBytes(planes.clips, nc)
        const controls = readControls(buffer, nctrl, nnames)
        const surfaces = readSurfaces(buffer, nsurf)
        const runs = readRuns(buffer, planes.runs.ptr, nr, planes.text.ptr, ntext, clips, nc)
        let focusValue: string | null = null
        if (hasFocusValue) {
          if (focusValueAt + focusValueLen > ntext) throw Error('Invalid focus value range')
          focusValue = focusValueLen > 0
            ? decoder.decode(new Uint8Array(buffer, planes.text.ptr + focusValueAt, focusValueLen))
            : ''
        }
        update_stage(surfaces.find(s => s.slotId === 1), ...readArt() as [string, string])
        update_map(surfaces.find(s => s.slotId === 2), map_game)
        update_icons(surfaces)
        lastFocus = focus
        lastFocusRev = focusRev
        return {
          abi,
          quit: !!(flags & FLAG_QUIT),
          selection: [anchor, caret],
          controls,
          surfaces,
          ring: !!(flags & FLAG_RING),
          modal: !(flags & FLAG_QUIT) && !!(flags & FLAG_MODAL),
          wakeup: decodeWakeup(flags, deadlineNs),
          focus,
          focusRev,
          focusValue,
          glassLayers,
          glyphLayers,
          memoryBytes: buffer.byteLength,
          quads: viewBytes(planes.quads, nq), count: nq,
          tris: viewBytes(planes.tris, nt), triCount: nt,
          icons: viewBytes(planes.icons, ni), iconCount: ni,
          glyphs: viewBytes(planes.glyphs, ng), glyphCount: ng,
          strokes: viewBytes(planes.strokes, ns), strokeCount: ns,
          images: viewBytes(planes.images, nim), imageCount: nim,
          clips, clipCount: nc,
          text: viewBytes(planes.text, ntext), textBytes: ntext,
          names: viewBytes(planes.names, nnames), nameBytes: nnames,
          runBytes: viewBytes(planes.runs, nr),
          runs,
        }
      })
    },
  }
}
