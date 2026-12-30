// plays the sounds and music of sound.js, and keeps the volumes of this browser
import { MUSIC, SOUNDS, make_music, make_samples } from './sound.js'

const STORE_KEY = 'floor_zero_sound'
const MUSIC_RATE = 24000
const FADE_S = 0.6
const settings = { sound: 0.6, music: 0.4, is_muted: false }
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY))
  for (const name of ['sound', 'music']) if (saved?.[name] >= 0 && saved[name] <= 1) settings[name] = saved[name]
  settings.is_muted = saved?.is_muted === true
} catch (error) { console.error('audio:load', error) }

let audio = null
let gains = null
let track = ''
let playing = null
const buffers = {}

function to_buffer(samples, rate) {
  const buffer = audio.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

// ears hear steps of loudness, so the slider is squared
const loudness = name => settings.is_muted ? 0 : settings[name] ** 2
function apply() {
  for (const name in gains) gains[name].gain.setTargetAtTime(loudness(name), audio.currentTime, 0.02)
}

// browsers keep a page silent until the first click or key
function unlock() {
  if (!audio) {
    audio = new AudioContext()
    gains = { sound: audio.createGain(), music: audio.createGain() }
    for (const name in gains) {
      gains[name].gain.value = loudness(name)
      gains[name].connect(audio.destination)
    }
    start_music()
  }
  if (audio.state !== 'running') audio.resume()
}
// capture on window and before map.js, which stops the keys it uses
addEventListener('pointerdown', unlock, { capture: true })
addEventListener('pointerup', unlock, { capture: true })
addEventListener('keydown', unlock, { capture: true })
// the game stops while the player is in another window, so its sound does too
addEventListener('blur', () => { audio?.suspend() })
addEventListener('focus', () => { audio?.resume() })

export function play(name) {
  if (!audio || settings.is_muted || settings.sound === 0) return
  const source = audio.createBufferSource()
  // never quite the same twice, or a hundred steps sound like a machine
  source.buffer = to_buffer(make_samples(SOUNDS[name], audio.sampleRate, 0.94 + Math.random() * 0.12), audio.sampleRate)
  source.connect(gains.sound)
  source.start()
}

function start_music() {
  if (playing) {
    const { source, fade } = playing
    fade.gain.setTargetAtTime(0, audio.currentTime, FADE_S / 4)
    source.stop(audio.currentTime + FADE_S)
    playing = null
  }
  if (!track) return
  buffers[track] ??= to_buffer(make_music(MUSIC[track], MUSIC_RATE), MUSIC_RATE)
  const source = audio.createBufferSource()
  const fade = audio.createGain()
  source.buffer = buffers[track]
  source.loop = true
  source.connect(fade).connect(gains.music)
  source.start()
  playing = { source, fade }
}

// a name in MUSIC, or '' for silence. it starts once the page may make sound
export function play_music(name) {
  if (name === track) return
  track = name
  if (audio) start_music()
}

export const get_settings = () => ({ ...settings })
export function change_settings(change) {
  Object.assign(settings, change)
  apply()
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)) } catch (error) { console.error('audio:save', error) }
}

// the mute button, the two sliders and the M key
export function connect_controls() {
  const mute = document.getElementById('sound_mute')
  const sliders = { sound: document.getElementById('sound_volume'), music: document.getElementById('music_volume') }
  const show = () => {
    mute.firstChild.textContent = settings.is_muted ? 'Unmute ' : 'Mute '
    for (const name in sliders) sliders[name].value = settings[name]
  }
  const toggle_mute = () => { change_settings({ is_muted: !settings.is_muted }); show() }
  mute.onclick = toggle_mute
  for (const name in sliders) {
    // moving a slider while muted means the player wants to hear it
    sliders[name].oninput = () => { change_settings({ [name]: sliders[name].valueAsNumber, is_muted: false }); show() }
  }
  sliders.sound.onchange = () => play('hit')
  addEventListener('keydown', e => {
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggle_mute()
  }, { capture: true })
  show()
}
