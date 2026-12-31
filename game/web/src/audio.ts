// plays the sounds and music of sound.ts, and keeps the volumes of this browser
import { MUSIC, SOUNDS, make_music, make_samples, type SongName, type SoundName } from './sound.ts'

export interface Settings { sound: number; music: number; is_muted: boolean }
type Volume = 'sound' | 'music'
interface PlayingVoice { name: SoundName; source: AudioBufferSourceNode }

const STORE_KEY = 'floor_zero_sound'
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

const settings: Settings = { sound: 0.6, music: 0.4, is_muted: false }
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY)!) as Partial<Settings> | null
  for (const name of ['sound', 'music'] as const) if (saved?.[name]! >= 0 && saved![name]! <= 1) settings[name] = saved![name]!
  settings.is_muted = saved?.is_muted === true
} catch (error) { console.error('audio:load', error) }

let audio: AudioContext | null = null
let gains: Record<Volume, GainNode> | null = null
let sfx_bus: DynamicsCompressorNode | null = null
let track: SongName | '' = ''
let playing: { source: AudioBufferSourceNode; fade: GainNode } | null = null
let is_focused = document.hasFocus()
const sfx_buffers: Partial<Record<SoundName, AudioBuffer>> = {}
const music_buffers: Partial<Record<SongName, AudioBuffer>> = {}
const last_played: Partial<Record<SoundName, number>> = {}
const active_voices: PlayingVoice[] = []

function to_buffer(samples: Float32Array<ArrayBuffer>, rate: number) {
  const buffer = audio!.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

function get_sfx_buffer(name: SoundName): AudioBuffer {
  if (!sfx_buffers[name]) sfx_buffers[name] = to_buffer(make_samples(SOUNDS[name], audio!.sampleRate), audio!.sampleRate)
  return sfx_buffers[name]!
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
    // pre-bake all SFX once so gameplay frames never synthesize on the fly
    for (const name in SOUNDS) get_sfx_buffer(name as SoundName)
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

export function play(name: SoundName) {
  // never queue sounds while unfocused/suspended, or they burst all at once on focus
  if (!audio || !is_focused || settings.is_muted || settings.sound === 0) return
  if (audio.state !== 'running') {
    audio.resume()
    return
  }
  if (!SOUNDS[name]) return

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
  source.buffer = get_sfx_buffer(name)
  // hardware-resampled pitch jitter: zero CPU cost, never sounds robotic
  source.playbackRate.value = 0.94 + Math.random() * 0.12
  source.connect(gains!.sound)
  const entry = { name, source }
  active_voices.push(entry)
  source.onended = () => remove_voice(entry)
  source.start()
}

function start_music() {
  if (playing) {
    const { source, fade } = playing
    fade.gain.setTargetAtTime(0, audio!.currentTime, FADE_S / 4)
    source.stop(audio!.currentTime + FADE_S)
    playing = null
  }
  if (!track || !MUSIC[track]) return
  music_buffers[track] ??= to_buffer(make_music(MUSIC[track], MUSIC_RATE), MUSIC_RATE)
  const source = audio!.createBufferSource()
  const fade = audio!.createGain()
  source.buffer = music_buffers[track]!
  source.loop = true
  source.connect(fade).connect(gains!.music)
  source.start()
  playing = { source, fade }
}

// a name in MUSIC, or '' for silence. it starts once the page may make sound
export function play_music(name: SongName | '') {
  if (name === track) return
  track = name
  if (audio) start_music()
}

export const get_settings = () => ({ ...settings })
// window.ts shows the volumes in the settings window
let on_change: () => void = () => {}
export const watch_settings = (fn: () => void) => { on_change = fn }
export function change_settings(change: Partial<Settings>) {
  Object.assign(settings, change)
  apply()
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)) } catch (error) { console.error('audio:save', error) }
}

export function connect_mute_key() {
  addEventListener('keydown', e => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    change_settings({ is_muted: !settings.is_muted })
    on_change()
  }, { capture: true })
}
