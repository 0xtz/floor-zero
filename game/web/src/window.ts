// opens the game and puts its parts together: the hero's save, the settings, the party, the map and the frames to draw
import { ABI_VERSION, EV, HEADER_BYTES, HEADER_WORDS, MAX_EDIT_BYTES } from './abi.ts'
import { FRESH_SAVE } from '../../../site/src/shared/game_exports.ts'
// before map/keys.ts: the party window must get the keys first
import { create_party } from './party/create_party.ts'
import { update_stage } from './stage.ts'
import { update_map } from './map/update_map.ts'
import { update_icons } from './icons.ts'
import { update_skill_tips } from './skill_tips.ts'
import { use_sounds } from './audio.ts'
import { type CloudSync, createCloudSync } from './account.ts'
import type { Words } from './save/types.ts'
import type { Frame } from './types.ts'
import { open_hero_save } from './window/hero_save.ts'
import { load_wasm, read_wasm_version } from './window/load_wasm.ts'
import { create_map_game } from './window/map_game.ts'
import { open_game } from './window/open_game.ts'
import { open_party_state } from './window/party_state.ts'
import { create_planes } from './window/planes.ts'
import { create_frame_reader } from './window/read_frame.ts'
import { open_settings } from './window/settings_window.ts'

export { ABI_VERSION, HEADER_WORDS, MAX_EDIT_BYTES }
export type GameWindow = Awaited<ReturnType<typeof openWindow>>

const MAX_U64 = 0xffffffffffffffffn
const MAX_U64_MS = Number(MAX_U64) / 1e6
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

export async function openWindow(source: Response | BufferSource, width: number, height: number, reduced: boolean, onSync: (() => unknown) | null = null) {
  // before the source is used up
  const wasm_version = read_wasm_version(source).catch(() => '')
  const game = open_game(await load_wasm(source), width, height, reduced)
  const { e, handle, guard } = game
  use_sounds(e)
  let last_focus = 0n
  let last_focus_rev = 0n
  // host/start.ts cannot draw again before its first step
  let has_stepped = false
  const redraw = () => { if (has_stepped) onSync?.() }

  const hero = open_hero_save(game)
  let in_party = false
  function save_hero() {
    // while in a party the server owns the hero and saves on each floor and trip end
    if (in_party || cloud.isInParty()) return
    const words = hero.save_if_new()
    if (words) cloud.onSave(words)
  }
  function apply_hero(words: Words) {
    if (!hero.apply(words)) return false
    onSync?.()
    return true
  }

  const settings = open_settings(game, {
    sign_out: () => cloud.signOut(),
    save_avatar: id => cloud.saveAvatar(id),
    redraw,
  })
  const cloud: CloudSync = createCloudSync({
    onProfile: settings.show_profile,
    onStatus: settings.show_status,
    onRemoteSave: apply_hero,
    onFreshHero: () => apply_hero([...FRESH_SAVE]),
    getLocalWords: hero.get_words,
  })

  const party_state = open_party_state(game, redraw)
  function start_party() {
    in_party = true
    cloud.pauseSaves()
  }
  const party = create_party({
    account: cloud,
    wasm_version,
    save: save_hero,
    apply_state: party_state.apply,
    walk_local: party_state.walk,
    on_start: start_party,
    on_rejoin_start: start_party,
    on_other_tab: start_party,
    // until the hero of the account is here nothing moves and nothing is saved: what the game shows is the server's trip
    on_end: async () => {
      if (await cloud.reloadFromAccount()) in_party = false
      else location.reload()
    },
  })
  settings.show()
  const map = create_map_game(game, { cloud, party, in_party: () => in_party, save: save_hero, sync: () => onSync?.() })

  let header_ptr: number
  try {
    header_ptr = guard(() => game.alloc(HEADER_BYTES))
  } catch (err) {
    if (!game.is_dead()) try { e.close_surface(handle) } catch {}
    throw err
  }
  const planes = create_planes(game)
  const read_frame = create_frame_reader(game, planes, header_ptr, surfaces => {
    update_stage(surfaces.find(s => s.slotId === 1), ...map.read_art() as [string, string])
    update_map(surfaces.find(s => s.slotId === 2), map.map_game)
    update_icons(surfaces)
    update_skill_tips(surfaces)
  })

  return {
    get dead() { return game.is_dead() },
    edit(now: number, id: bigint, command: number, anchor: number, caret: number, data = '', basis: bigint | number | undefined = undefined) {
      const payload = encoder.encode(data)
      if (payload.length > MAX_EDIT_BYTES) return false
      const now_ns = msToNs(now)
      const basis_rev = toBasisU64(basis, id === last_focus ? last_focus_rev : 0n)
      return guard(() => {
        const { input } = planes
        planes.ensurePlane(input, Math.max(payload.length, 1))
        if (payload.length > 0) new Uint8Array(e.memory.buffer, input.ptr, payload.length).set(payload)
        return !!e.edit_surface(handle, id, now_ns, basis_rev, command, anchor, caret, input.ptr, payload.length)
      })
    },
    close() {
      if (game.is_dead()) return
      cloud.close()
      game.close()
      e.blood_free(header_ptr, HEADER_BYTES)
      map.free()
      party_state.free()
      planes.free()
    },
    // Returns the stepped frame snapshot. Borrowed `Uint8Array` plane views are invalidated
    // (or detached if Wasm linear memory grows) on the next `step()`, `edit()`, or `close()`.
    step(now: number, kind = 0, mods = 0, a = 0, b = 0): Frame {
      const now_ns = msToNs(now)
      const wait = cloud.isWaiting()
      const allow = !wait || kind === 0 || kind === EV.resize
      return guard(() => {
        const ok = e.step_surface(
          handle, now_ns, allow ? kind : 0, allow ? mods : 0, allow ? a : 0, allow ? b : 0, header_ptr, HEADER_WORDS,
        )
        if (!ok) throw Error('Surface rejected frame')
        if (!wait) save_hero()
        settings.read()
        has_stepped = true
        const frame = read_frame()
        last_focus = frame.focus
        last_focus_rev = frame.focusRev
        return frame
      })
    },
  }
}
