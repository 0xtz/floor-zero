// plays the sounds and music that Blood makes, and keeps the volumes of this browser
import { type SoundSettings, read_sound_settings, save_sound_settings } from '../../../site/src/shared/sound_settings.ts'
import { VOICE_KINDS } from '../../../site/src/shared/blood_numbers.ts'
import type { GameExports } from '../../../site/src/shared/game_exports.ts'
import { MUSIC, SOUNDS, make_music, make_sound, type SongName, type SoundName } from './sound.ts'
import { load_wasm } from './window/load_wasm.ts'

type Volume = 'sound' | 'music'
interface PlayingVoice { name: SoundName; source: AudioBufferSourceNode }

const MUSIC_RATE = 24000
const FADE_S = 0.6
const MAX_VOICES = 10
const DEFAULT_COOLDOWN_MS = 45
const DEFAULT_MAX_SAME = 2

// prevent rapid duplicate stacking per sound
const COOLDOWNS: Partial<Record<SoundName, number>> = {
  step: 110,
  jump: 90,
  land: 90,
  dash: 110,
  swing: 70,
  hit: 50,
  power_ready: 180,
  power_strike: 140,
  hurt: 95,
  fall: 300,
  bolt: 65,
  heal: 180,
  guard: 140,
  rage: 220,
  chill: 160,
  shot: 70,
  ring: 120,
  slam: 140,
  monster_windup: 140,
  monster_attack: 90,
  monster_fall: 80,
  wall_crack: 160,
  explosion: 90,
  stone_pickup: 45,
  chest_open: 220,
  stairs_open: 400,
}
const MAX_SAME: Partial<Record<SoundName, number>> = {
  step: 1,
  fall: 1,
  monster_windup: 1,
  stairs_open: 1,
  chest_open: 1,
}

const settings = read_sound_settings()

let audio: AudioContext | null = null
let gains: Record<Volume, GainNode> | null = null
let sfx_bus: DynamicsCompressorNode | null = null
let track: SongName | '' = ''
let playing: { source: AudioBufferSourceNode; fade: GainNode } | null = null
let is_focused = document.hasFocus()
// the compiled game: it makes the samples
let game: GameExports | null = null
// every kind of every sound, made once
const sfx_buffers: Partial<Record<SoundName, AudioBuffer[]>> = {}
const last_kind: Record<string, number> = {}
const music_buffers: Partial<Record<SongName, AudioBuffer>> = {}
const last_played: Partial<Record<SoundName, number>> = {}
const active_voices: PlayingVoice[] = []

function to_buffer(samples: Float32Array<ArrayBuffer>, rate: number) {
  const buffer = audio!.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

// all effects at once (about 0.1 s), when the page may make sound: a fight never waits for one
function make_effects() {
  if (!audio || !game) return
  for (const name in SOUNDS) {
    const kinds: AudioBuffer[] = []
    for (;;) {
      const samples = make_sound(game, SOUNDS[name as SoundName], kinds.length, audio.sampleRate)
      if (!samples.length) break
      kinds.push(to_buffer(samples, audio.sampleRate))
    }
    sfx_buffers[name as SoundName] = kinds
  }
}

// window.ts hands over the game it loaded
export function use_sounds(e: GameExports) {
  game = e
  make_effects()
  start_music()
}

// for sounds.html, which has no game
export async function load_sounds(url: string) {
  const e = await load_wasm(await fetch(url))
  e.__wasm_call_ctors?.()
  use_sounds(e)
}

// never the same kind twice in a row. steps go in turn: left, right
function next_kind(name: SoundName, count: number, voice: number) {
  const key = `${name}${voice}`
  const last = last_kind[key] ?? -1
  let next = name === 'step' ? last + 1 : Math.floor(Math.random() * (count - (last < 0 ? 0 : 1)))
  if (name !== 'step' && last >= 0 && next >= last) next++
  return last_kind[key] = next % count
}

// ears hear steps of loudness, so the slider is squared
const loudness = (name: Volume) => settings.is_muted ? 0 : settings[name] ** 2
function apply() {
  if (!gains || !audio) return
  for (const name in gains) gains[name as Volume].gain.setTargetAtTime(loudness(name as Volume), audio.currentTime, 0.02)
}

function remove_voice(entry: PlayingVoice) {
  const at = active_voices.indexOf(entry)
  if (at >= 0) active_voices.splice(at, 1)
}

// browsers keep a page silent until the first click or key
function unlock() {
  if (!audio) {
    audio = new AudioContext()
    gains = { sound: audio.createGain(), music: audio.createGain() }
    // gentle compressor stops overlapping hits/explosions from clipping
    sfx_bus = audio.createDynamicsCompressor()
    sfx_bus.threshold.value = -10
    sfx_bus.knee.value = 18
    sfx_bus.ratio.value = 4
    sfx_bus.attack.value = 0.003
    sfx_bus.release.value = 0.14
    gains.sound.gain.value = loudness('sound')
    gains.sound.connect(sfx_bus).connect(audio.destination)
    gains.music.gain.value = loudness('music')
    gains.music.connect(audio.destination)
    make_effects()
    start_music()
  }
  if (audio.state !== 'running') audio.resume()
}
// capture on window and before map/keys.ts, which stops the keys it uses
addEventListener('pointerdown', unlock, { capture: true })
addEventListener('pointerup', unlock, { capture: true })
addEventListener('keydown', unlock, { capture: true })
// the game stops while the player is in another window, so its sound does too
addEventListener('blur', () => { is_focused = false; audio?.suspend() })
addEventListener('focus', () => { is_focused = true; audio?.resume() })

// voice: whose, for the sounds of monsters (VOICE_ in sound/cries.blood)
export function play(name: SoundName, voice = 0) {
  // never queue sounds while unfocused/suspended, or they burst all at once on focus
  if (!audio || !is_focused || settings.is_muted || settings.sound === 0) return
  if (audio.state !== 'running') {
    audio.resume()
    return
  }
  const kinds = sfx_buffers[name]
  if (!kinds?.length) return

  const now = performance.now()
  const cooldown = COOLDOWNS[name] ?? DEFAULT_COOLDOWN_MS
  if (now - (last_played[name] ?? -Infinity) < cooldown) return

  const max_same = MAX_SAME[name] ?? DEFAULT_MAX_SAME
  let same_count = 0
  let oldest_same: PlayingVoice | null = null
  for (let i = 0; i < active_voices.length; i++) {
    if (active_voices[i].name !== name) continue
    same_count++
    if (!oldest_same) oldest_same = active_voices[i]
  }
  if (same_count >= max_same && oldest_same) {
    if (name === 'step') return
    try { oldest_same.source.stop() } catch {}
    remove_voice(oldest_same)
  }
  if (active_voices.length >= MAX_VOICES) {
    const oldest = active_voices.shift()!
    try { oldest.source.stop() } catch {}
  }

  last_played[name] = now
  const source = audio.createBufferSource()
  const count = name.startsWith('monster_') ? VOICE_KINDS : kinds.length
  source.buffer = kinds[voice * VOICE_KINDS + next_kind(name, count, voice)]
  // a little higher or lower each time, on top of the kinds
  source.playbackRate.value = 0.97 + Math.random() * 0.06
  source.connect(gains!.sound)
  const entry = { name, source }
  active_voices.push(entry)
  source.onended = () => remove_voice(entry)
  source.start()
}

function start_music() {
  if (!audio) return
  if (playing) {
    const { source, fade } = playing
    fade.gain.setTargetAtTime(0, audio.currentTime, FADE_S / 4)
    source.stop(audio.currentTime + FADE_S)
    playing = null
  }
  if (!track || !game) return
  const name = track
  if (!music_buffers[name]) {
    // a loop takes about 0.2 s to make, once. not in the middle of a drawing
    setTimeout(() => {
      if (music_buffers[name]) return
      music_buffers[name] = to_buffer(make_music(game!, MUSIC[name], MUSIC_RATE), MUSIC_RATE)
      if (track === name) start_music()
    }, 0)
    return
  }
  const source = audio.createBufferSource()
  const fade = audio.createGain()
  source.buffer = music_buffers[name]!
  source.loop = true
  source.connect(fade).connect(gains!.music)
  source.start()
  playing = { source, fade }
}

// a name in MUSIC, or '' for silence. it starts once the page may make sound
export function play_music(name: SongName | '') {
  if (name === track) return
  track = name
  start_music()
}

export const get_settings = () => ({ ...settings })
// window.ts shows the volumes in the settings window
let on_change: () => void = () => {}
export const watch_settings = (fn: () => void) => { on_change = fn }
export function change_settings(change: Partial<SoundSettings>) {
  Object.assign(settings, change)
  apply()
  save_sound_settings(settings)
}

export function connect_mute_key() {
  addEventListener('keydown', e => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    change_settings({ is_muted: !settings.is_muted })
    on_change()
  }, { capture: true })
}
