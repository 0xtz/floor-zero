// sound effects and music, made from numbers: no audio files. listen to them on /game/sounds.html
// audio.ts plays them, this file runs without a browser too
// a sound is a list of layers. each layer sweeps pitch/cutoff over time with its own envelope:
//   wave         square, saw, sine, tri or noise
//   from, to     start and end pitch in Hz (for noise: filter cutoff Hz)
//   ms, at       length in ms, and start offset in ms
//   vol          0 to 1
//   rise         attack fade-in in ms (default 2)
//   hold         sustain time before decay in ms (default 0)
//   decay        decay curve exponent (higher = snappier tail, default 2.4)
//   pitch_curve  exponent on sweep progress (< 1 snaps fast at the start, default 1)
//   filter       for noise or tones: 'lp' (lowpass), 'bp' (bandpass), 'hp' (highpass)
//   cutoff       fixed lowpass cutoff in Hz for warming square/saw/tri waves
//   q            filter resonance (default 0.9)
import { FOE_DYING, FOE_EMERGE, FOE_REST, FOE_SLAM, FOE_SLAMMED, FOE_SWOOP, FOE_WINDUP } from '../../../site/src/shared/blood_numbers.ts'

export interface Layer {
  wave: 'square' | 'saw' | 'sine' | 'tri' | 'noise'
  from: number
  to: number
  ms: number
  vol: number
  at?: number
  rise?: number
  hold?: number
  decay?: number
  pitch_curve?: number
  filter?: 'lp' | 'bp' | 'hp'
  cutoff?: number
  q?: number
}
export const SOUNDS = {
  // moves
  step: [
    { wave: 'noise', filter: 'bp', from: 950, to: 420, q: 1.6, ms: 48, vol: 0.26, rise: 3, decay: 3.2 },
    { wave: 'sine', from: 115, to: 52, ms: 44, vol: 0.16, rise: 1, decay: 3.5, pitch_curve: 0.5 },
  ],
  jump: [
    { wave: 'noise', filter: 'bp', from: 700, to: 2100, q: 1.4, ms: 120, vol: 0.22, rise: 18, decay: 2.0 },
    { wave: 'tri', from: 210, to: 460, ms: 115, vol: 0.18, rise: 6, decay: 2.2, cutoff: 1400, pitch_curve: 0.7 },
  ],
  land: [
    { wave: 'sine', from: 140, to: 44, ms: 110, vol: 0.42, rise: 1, decay: 3.0, pitch_curve: 0.45 },
    { wave: 'noise', filter: 'lp', from: 1100, to: 240, ms: 85, vol: 0.28, rise: 2, decay: 2.8 },
  ],
  // attacks
  swing: [
    { wave: 'noise', filter: 'bp', from: 2400, to: 580, q: 1.7, ms: 145, vol: 0.42, rise: 26, decay: 2.2, pitch_curve: 0.8 },
    { wave: 'tri', from: 540, to: 180, ms: 95, vol: 0.12, rise: 12, decay: 2.6, cutoff: 1600 },
  ],
  hit: [
    { wave: 'sine', from: 155, to: 42, ms: 115, vol: 0.52, rise: 1, decay: 3.2, pitch_curve: 0.4 },
    { wave: 'noise', filter: 'bp', from: 2800, to: 650, q: 1.1, ms: 70, vol: 0.45, rise: 1, decay: 3.4 },
    { wave: 'saw', from: 240, to: 75, ms: 65, vol: 0.22, rise: 1, decay: 3.5, cutoff: 950, pitch_curve: 0.5 },
  ],
  power_ready: [
    { wave: 'sine', from: 659, to: 659, ms: 160, vol: 0.24, rise: 4, decay: 2.4 },
    { wave: 'tri', from: 1318, to: 1318, ms: 110, vol: 0.08, rise: 3, decay: 3.2, cutoff: 3200 },
    { wave: 'sine', from: 988, to: 988, ms: 260, at: 75, vol: 0.28, rise: 4, decay: 2.2 },
    { wave: 'tri', from: 1976, to: 1976, ms: 190, at: 75, vol: 0.08, rise: 3, decay: 3.0, cutoff: 4000 },
  ],
  power_strike: [
    { wave: 'noise', filter: 'bp', from: 600, to: 3200, q: 1.8, ms: 115, vol: 0.34, rise: 75, decay: 1.8 },
    { wave: 'saw', from: 130, to: 440, ms: 115, vol: 0.16, rise: 70, decay: 1.8, cutoff: 1100 },
    { wave: 'sine', from: 185, to: 32, ms: 380, at: 100, vol: 0.65, rise: 1, decay: 2.6, pitch_curve: 0.35 },
    { wave: 'noise', filter: 'lp', from: 4200, to: 260, ms: 320, at: 100, vol: 0.58, rise: 2, decay: 2.4 },
    { wave: 'tri', from: 740, to: 165, ms: 180, at: 100, vol: 0.2, rise: 2, decay: 2.8, cutoff: 1800, pitch_curve: 0.6 },
  ],
  hurt: [
    { wave: 'sine', from: 135, to: 52, ms: 120, vol: 0.42, rise: 1, decay: 2.8, pitch_curve: 0.45 },
    { wave: 'saw', from: 260, to: 88, ms: 150, vol: 0.24, rise: 3, decay: 2.6, cutoff: 820 },
    { wave: 'noise', filter: 'bp', from: 1600, to: 420, q: 1.2, ms: 85, vol: 0.32, rise: 2, decay: 3.0 },
  ],
  fall: [
    { wave: 'saw', from: 392, to: 370, ms: 180, vol: 0.18, rise: 12, decay: 1.8, cutoff: 900 },
    { wave: 'saw', from: 311, to: 294, ms: 180, at: 165, vol: 0.18, rise: 12, decay: 1.8, cutoff: 820 },
    { wave: 'saw', from: 233, to: 92, ms: 540, at: 330, vol: 0.22, rise: 10, decay: 2.0, cutoff: 700 },
    { wave: 'sine', from: 95, to: 36, ms: 300, at: 720, vol: 0.46, rise: 2, decay: 2.8, pitch_curve: 0.45 },
    { wave: 'noise', filter: 'lp', from: 900, to: 180, ms: 180, at: 720, vol: 0.25, rise: 2, decay: 3.0 },
  ],
  // monsters
  monster_windup: [
    { wave: 'saw', from: 68, to: 150, ms: 290, vol: 0.28, rise: 110, hold: 40, decay: 1.8, cutoff: 420 },
    { wave: 'noise', filter: 'bp', from: 280, to: 980, q: 1.5, ms: 290, vol: 0.34, rise: 120, hold: 40, decay: 1.8 },
  ],
  monster_attack: [
    { wave: 'noise', filter: 'bp', from: 2100, to: 420, q: 1.3, ms: 130, vol: 0.42, rise: 12, decay: 2.5 },
    { wave: 'saw', from: 190, to: 68, ms: 125, vol: 0.24, rise: 4, decay: 2.8, cutoff: 750, pitch_curve: 0.55 },
  ],
  monster_fall: [
    { wave: 'saw', from: 320, to: 48, ms: 240, vol: 0.24, rise: 3, decay: 2.4, cutoff: 900, pitch_curve: 0.55 },
    { wave: 'noise', filter: 'lp', from: 2600, to: 190, ms: 300, at: 35, vol: 0.4, rise: 4, decay: 2.5 },
    { wave: 'sine', from: 100, to: 38, ms: 180, at: 50, vol: 0.35, rise: 1, decay: 3.0, pitch_curve: 0.4 },
  ],
  wall_crack: [
    // initial sharp fracture snap
    { wave: 'noise', filter: 'bp', from: 1850, to: 620, q: 1.5, ms: 42, vol: 0.42, rise: 1, decay: 3.4 },
    // staggered falling stone chips
    { wave: 'noise', filter: 'bp', from: 1500, to: 520, q: 1.8, ms: 38, at: 48, vol: 0.28, rise: 1, decay: 3.6 },
    { wave: 'noise', filter: 'bp', from: 1200, to: 420, q: 1.6, ms: 48, at: 105, vol: 0.3, rise: 2, decay: 3.2 },
    { wave: 'noise', filter: 'hp', from: 2200, to: 900, ms: 35, at: 155, vol: 0.18, rise: 1, decay: 3.8 },
    // cohesive rock crumble and settle thud
    { wave: 'noise', filter: 'lp', from: 980, to: 180, ms: 260, at: 15, vol: 0.36, rise: 12, decay: 2.5 },
    { wave: 'sine', from: 74, to: 36, ms: 180, at: 95, vol: 0.26, rise: 3, decay: 3.0, pitch_curve: 0.5 },
  ],
  // a hit that armour stops: short, hard metal
  clank: [
    { wave: 'square', from: 1180, to: 1120, ms: 70, vol: 0.16, rise: 1, decay: 3.4, cutoff: 3600 },
    { wave: 'tri', from: 2730, to: 2640, ms: 110, vol: 0.18, rise: 1, decay: 3.0 },
    { wave: 'noise', filter: 'hp', from: 5200, to: 3400, ms: 30, vol: 0.28, rise: 1, decay: 3.6 },
  ],
  // a golem's slam lands: a low thud and stones
  slam: [
    { wave: 'sine', from: 92, to: 30, ms: 340, vol: 0.62, rise: 2, decay: 2.6, pitch_curve: 0.4 },
    { wave: 'noise', filter: 'lp', from: 700, to: 90, ms: 300, vol: 0.5, rise: 2, decay: 2.6 },
  ],
  // dungeon
  explosion: [
    { wave: 'noise', filter: 'bp', from: 3200, to: 700, q: 0.9, ms: 95, vol: 0.55, rise: 1, decay: 3.0 },
    { wave: 'sine', from: 145, to: 28, ms: 520, vol: 0.68, rise: 1, decay: 2.6, pitch_curve: 0.32 },
    { wave: 'noise', filter: 'lp', from: 2600, to: 110, ms: 680, at: 18, vol: 0.62, rise: 6, decay: 2.2 },
  ],
  stone_pickup: [
    { wave: 'sine', from: 1047, to: 1047, ms: 95, vol: 0.22, rise: 2, decay: 2.8 },
    { wave: 'tri', from: 2093, to: 2093, ms: 60, vol: 0.08, rise: 2, decay: 3.4, cutoff: 4500 },
    { wave: 'sine', from: 1568, to: 1568, ms: 210, at: 60, vol: 0.24, rise: 2, decay: 2.4 },
    { wave: 'tri', from: 3136, to: 3136, ms: 130, at: 60, vol: 0.06, rise: 2, decay: 3.2, cutoff: 5000 },
  ],
  chest_open: [
    { wave: 'noise', filter: 'bp', from: 1200, to: 480, q: 1.4, ms: 75, vol: 0.28, rise: 4, decay: 2.8 },
    { wave: 'sine', from: 523, to: 523, ms: 160, at: 60, vol: 0.22, rise: 4, decay: 2.2 },
    { wave: 'sine', from: 659, to: 659, ms: 180, at: 120, vol: 0.24, rise: 4, decay: 2.2 },
    { wave: 'sine', from: 784, to: 784, ms: 260, at: 180, vol: 0.28, rise: 4, decay: 2.0 },
    { wave: 'tri', from: 1568, to: 1568, ms: 190, at: 180, vol: 0.08, rise: 4, decay: 2.8, cutoff: 3800 },
  ],
  stairs_open: [
    { wave: 'noise', filter: 'lp', from: 620, to: 160, ms: 420, vol: 0.42, rise: 28, hold: 120, decay: 1.8 },
    { wave: 'sine', from: 95, to: 48, ms: 380, vol: 0.34, rise: 20, decay: 2.2 },
    { wave: 'tri', from: 440, to: 440, ms: 280, at: 180, vol: 0.16, rise: 10, decay: 2.2, cutoff: 1900 },
    { wave: 'tri', from: 659, to: 659, ms: 380, at: 260, vol: 0.2, rise: 10, decay: 2.0, cutoff: 2400 },
  ],
  rush_horn: [
    // deep warning horn + low stone rumble
    { wave: 'saw', from: 110, to: 104, ms: 1350, vol: 0.34, rise: 90, hold: 700, decay: 1.6, cutoff: 480 },
    { wave: 'saw', from: 165, to: 155, ms: 1250, at: 40, vol: 0.22, rise: 110, hold: 620, decay: 1.7, cutoff: 620 },
    { wave: 'tri', from: 55, to: 48, ms: 1450, vol: 0.36, rise: 60, hold: 760, decay: 1.8, cutoff: 240 },
    { wave: 'noise', filter: 'lp', from: 420, to: 120, ms: 1100, vol: 0.3, rise: 80, hold: 420, decay: 2.0 },
  ],
  // skills
  dash: [
    { wave: 'noise', filter: 'bp', from: 3200, to: 650, q: 1.5, ms: 155, vol: 0.36, rise: 16, decay: 2.4, pitch_curve: 0.65 },
    { wave: 'sine', from: 260, to: 95, ms: 110, vol: 0.14, rise: 4, decay: 2.8, pitch_curve: 0.5 },
  ],
  bolt: [
    { wave: 'saw', from: 1100, to: 280, ms: 110, vol: 0.2, rise: 2, decay: 2.8, cutoff: 2400, pitch_curve: 0.55 },
    { wave: 'noise', filter: 'hp', from: 2800, to: 1200, ms: 80, vol: 0.24, rise: 2, decay: 3.2 },
  ],
  heal: [
    { wave: 'sine', from: 523, to: 523, ms: 200, vol: 0.2, rise: 16, decay: 2.2 },
    { wave: 'sine', from: 659, to: 659, ms: 220, at: 70, vol: 0.22, rise: 16, decay: 2.2 },
    { wave: 'sine', from: 1047, to: 1047, ms: 300, at: 140, vol: 0.2, rise: 18, decay: 2.0 },
  ],
  guard: [
    { wave: 'tri', from: 420, to: 380, ms: 120, vol: 0.24, rise: 2, decay: 2.6, cutoff: 2000 },
    { wave: 'sine', from: 840, to: 760, ms: 160, vol: 0.14, rise: 2, decay: 2.8 },
    { wave: 'noise', filter: 'hp', from: 3200, to: 1800, ms: 55, vol: 0.18, rise: 1, decay: 3.4 },
  ],
  rage: [
    { wave: 'saw', from: 92, to: 185, ms: 240, vol: 0.28, rise: 35, decay: 2.0, cutoff: 640 },
    { wave: 'noise', filter: 'bp', from: 420, to: 1400, q: 1.3, ms: 220, vol: 0.26, rise: 35, decay: 2.0 },
  ],
  chill: [
    { wave: 'sine', from: 1397, to: 1319, ms: 220, vol: 0.16, rise: 6, decay: 2.6 },
    { wave: 'sine', from: 2093, to: 1976, ms: 180, at: 45, vol: 0.1, rise: 4, decay: 2.8 },
    { wave: 'noise', filter: 'hp', from: 4200, to: 2600, ms: 120, vol: 0.12, rise: 8, decay: 2.8 },
  ],
  shot: [
    { wave: 'noise', filter: 'bp', from: 1800, to: 700, q: 1.8, ms: 65, vol: 0.22, rise: 4, decay: 3.0 },
    { wave: 'tri', from: 460, to: 180, ms: 60, vol: 0.12, rise: 2, decay: 3.0, cutoff: 1400 },
  ],
  ring: [
    { wave: 'sine', from: 170, to: 52, ms: 260, vol: 0.36, rise: 8, decay: 2.4, pitch_curve: 0.5 },
    { wave: 'noise', filter: 'bp', from: 950, to: 280, q: 1.2, ms: 210, vol: 0.24, rise: 14, decay: 2.2 },
  ],
} satisfies Record<string, Layer[]>
export type SoundName = keyof typeof SOUNDS

// anti-aliased polyBLEP helper so square/saw don't buzz harshly
function poly_blep(t: number, dt: number) {
  if (t < dt) {
    const x = t / dt
    return x + x - x * x - 1
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt
    return x * x + x + x + 1
  }
  return 0
}

function sample_wave(wave: Layer['wave'], turn: number, dt: number) {
  const phase = turn - Math.floor(turn)
  if (wave === 'sine') return Math.sin(2 * Math.PI * phase)
  if (wave === 'tri') return 4 * Math.abs(phase - 0.5) - 1
  if (wave === 'saw') return 2 * phase - 1 - poly_blep(phase, dt)
  if (wave === 'square') {
    const raw = phase < 0.5 ? 1 : -1
    return raw + poly_blep(phase, dt) - poly_blep((phase + 0.5) % 1, dt)
  }
  return 0
}

// gentle soft knee limiter so quiet tails stay clear and loud peaks don't crunch
function soft_limit(x: number) {
  const abs = Math.abs(x)
  if (abs <= 0.78) return x
  return Math.sign(x) * (0.78 + 0.22 * Math.tanh((abs - 0.78) / 0.22))
}

// the samples of one sound, -1 to 1. pitch 1.05 is a little higher and shorter
export function make_samples(layers: Layer[], rate: number, pitch = 1) {
  let end_ms = 0
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i]
    const stop = (layer.at ?? 0) + layer.ms
    if (stop > end_ms) end_ms = stop
  }
  const out = new Float32Array(Math.ceil(end_ms / 1000 / pitch * rate))
  const max_hz = rate * 0.42
  for (let l = 0; l < layers.length; l++) {
    const {
      wave,
      from,
      to,
      ms,
      at = 0,
      vol,
      rise = 2,
      hold = 0,
      decay = 2.4,
      pitch_curve = 1,
      filter = 'lp',
      cutoff = 0,
      q = 0.9,
    } = layers[l]
    const start = Math.floor(at / 1000 / pitch * rate)
    const count = Math.floor(ms / 1000 / pitch * rate)
    if (count <= 0) continue
    const rise_count = Math.max(1, rise / 1000 / pitch * rate)
    const hold_end = Math.min(count, Math.floor((rise + hold) / 1000 / pitch * rate))
    const decay_span = Math.max(1, count - hold_end)
    const ratio = to / from
    const is_noise = wave === 'noise'
    const use_filter = is_noise || cutoff > 0
    const damp = 1 / Math.max(0.5, q)
    const bp_gain = filter === 'bp' ? Math.sqrt(Math.max(1, q)) * 0.9 : 1
    let turn = 0
    let lp = 0
    let bp = 0
    const limit_i = Math.min(count, out.length - start)
    for (let i = 0; i < limit_i; i++) {
      const part = i / count
      const curved = pitch_curve === 1 ? part : part ** pitch_curve
      const hz = from * (ratio ** curved) * pitch
      let value
      if (is_noise) {
        value = Math.random() * 2 - 1
      } else {
        const dt = Math.min(0.45, hz / rate)
        value = sample_wave(wave, turn, dt)
        turn += dt
      }
      if (use_filter) {
        const fc = Math.min(max_hz, Math.max(20, is_noise ? hz : cutoff))
        const f = Math.min(0.85, 2 * Math.sin(Math.PI * fc / rate))
        lp += f * bp
        const hp = value - lp - damp * bp
        bp += f * hp
        if (filter === 'bp') value = bp * bp_gain
        else if (filter === 'hp') value = hp
        else value = lp
      }
      let env
      if (i < rise_count) env = i / rise_count
      else if (i < hold_end) env = 1
      else {
        const t = (i - hold_end) / decay_span
        env = (1 - t) ** decay
      }
      out[start + i] += value * vol * env
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = soft_limit(out[i])
  return out
}

// music: one bar of 8 steps for each chord. a note rings until the next one, a dot is a rest.
// arp picks notes from the chord, 0 is its lowest
interface Voice { wave: Layer['wave']; vol: number; ms: number; steps: (number | undefined)[]; cutoff?: number }
export interface Song {
  step_ms: number
  chords: string[]
  arp: Voice
  bass: Voice
  melody: { wave: Layer['wave']; vol: number; cutoff?: number; notes: string }
  drums?: { low: number[]; high: number[] }
}
export type SongName = 'town' | 'dungeon' | 'boss'
export const MUSIC: Record<SongName, Song> = {
  town: {
    step_ms: 230,
    chords: ['G2 B3 D4 G4', 'E2 B3 E4 G4', 'C3 G3 C4 E4', 'D3 A3 D4 F#4', 'G2 B3 D4 G4', 'E2 B3 E4 G4', 'A2 C4 E4 A4', 'D3 A3 D4 F#4',
      'C3 G3 C4 E4', 'G2 B3 D4 G4', 'A2 C4 E4 A4', 'E2 B3 E4 G4', 'C3 G3 C4 E4', 'D3 A3 D4 F#4', 'G2 B3 D4 G4', 'G2 B3 D4 G4'],
    arp: { wave: 'tri', vol: 0.14, ms: 420, steps: [1, 2, 3, 2, 1, 2, 3, 2], cutoff: 2000 },
    bass: { wave: 'tri', vol: 0.34, ms: 900, steps: [0, 4], cutoff: 650 },
    melody: { wave: 'tri', vol: 0.28, cutoff: 2400, notes: `
      B4 . D5 . G4 . A4 B4   G4 . . . E4 . . .   E4 . G4 . C5 . B4 A4   A4 . . . F#4 . . .
      B4 . D5 . G5 . F#5 E5   E5 . B4 . G4 . . .   A4 . C5 . E5 . D5 C5   D5 . . . A4 . . .
      E5 . . D5 C5 . G4 .   D5 . . B4 G4 . . .   C5 . . B4 A4 . E4 .   B4 . . . G4 . . .
      E4 . G4 . C5 . E5 .   D5 . A4 . F#4 . A4 .   G4 . . . B4 . . .   G4 . . . . . . .` },
  },
  dungeon: {
    step_ms: 330,
    chords: ['A2 E3 A3 C4', 'A2 E3 A3 B3', 'F2 C3 A3 C4', 'E2 B2 G#3 B3', 'A2 E3 A3 C4', 'D3 A3 D4 F4', 'F2 C3 A3 C4', 'E2 B2 G#3 B3'],
    arp: { wave: 'sine', vol: 0.18, ms: 1100, steps: [1, , , 2, , , 3, ,] },
    bass: { wave: 'tri', vol: 0.3, ms: 2900, steps: [0], cutoff: 520 },
    melody: { wave: 'tri', vol: 0.18, cutoff: 1800, notes: `
      . . . . E5 . . .   . . D5 . B4 . . .   . . . . C5 . . .   . . B4 . G#4 . . .
      . . . . A4 . C5 .   F5 . . . D5 . . .   . . C5 . A4 . . .   B4 . . . . . . .` },
  },
  boss: {
    step_ms: 165,
    chords: ['D2 D3 F3 A3', 'D2 D3 F3 A3', 'A#2 D3 F3 A#3', 'C3 E3 G3 C4', 'D2 D3 F3 A3', 'D2 D3 F3 A3', 'G2 D3 G3 A#3', 'A2 C#3 E3 A3'],
    arp: { wave: 'square', vol: 0.08, ms: 150, steps: [1, 2, 3, 2, 1, 2, 3, 2], cutoff: 1600 },
    bass: { wave: 'saw', vol: 0.22, ms: 190, steps: [0, 1, 2, 3, 4, 5, 6, 7], cutoff: 680 },
    melody: { wave: 'square', vol: 0.13, cutoff: 2100, notes: `
      D5 . . . A4 . D5 .   F5 . E5 . D5 . . .   D5 . . . A#4 . D5 .   E5 . . . C5 . . .
      D5 . . . F5 . A5 .   G5 . F5 . E5 . D5 .   A#4 . D5 . G5 . . .   E5 . . . C#5 . . .` },
    drums: { low: [0, 3, 4], high: [2, 6] },
  },
}

const SEMITONES: Record<string, number | undefined> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }
export function note_hz(note: string) {
  const semitone = SEMITONES[note.slice(0, -1)]
  if (semitone === undefined) throw Error(`sound: no note ${note}`)
  return 440 * 2 ** ((semitone - 9) / 12 + Number(note.at(-1)) - 4)
}

// one round of the song. the end of it rings on over the start, so the loop has no gap
export function make_music({ step_ms, chords, arp, bass, melody, drums }: Song, rate: number) {
  const layers: Layer[] = []
  const add = (wave: Layer['wave'], note: string, step: number, ms: number, vol: number, cutoff = 0) => {
    const hz = note_hz(note)
    layers.push({ wave, from: hz, to: hz, at: step * step_ms, ms, vol, rise: 10, decay: 2.0, cutoff })
  }
  chords.forEach((chord, bar) => {
    const notes = chord.split(' ')
    const start = bar * 8
    arp.steps.forEach((pick, i) => add(arp.wave, notes[pick!], start + i, arp.ms, arp.vol, arp.cutoff ?? 0))
    for (const i of bass.steps) add(bass.wave, notes[0], start + i!, bass.ms, bass.vol, bass.cutoff ?? 0)
    for (const i of drums?.low ?? []) layers.push({ wave: 'sine', from: 135, to: 42, at: (start + i) * step_ms, ms: 150, vol: 0.36, rise: 1, decay: 3.0, pitch_curve: 0.45 })
    for (const i of drums?.high ?? []) layers.push({ wave: 'noise', filter: 'hp', from: 3200, to: 2200, at: (start + i) * step_ms, ms: 80, vol: 0.14, rise: 1, decay: 3.2 })
  })
  const notes = melody.notes.trim().split(/\s+/)
  notes.forEach((note, i) => {
    if (note === '.') return
    let length = 1
    while (notes[i + length] === '.') length++
    add(melody.wave, note, i, length * step_ms * 1.5, melody.vol, melody.cutoff ?? 0)
  })
  const samples = make_samples(layers, rate)
  const out = new Float32Array(Math.round(chords.length * 8 * step_ms / 1000 * rate))
  samples.forEach((value, i) => { out[i % out.length] += value })
  for (let i = 0; i < out.length; i++) out[i] = soft_limit(out[i])
  return out
}

// what happened between two frames, as names of SOUNDS. a frame is
// { floor, height, swing_ms, is_power, safe_ms, fall_ms, power_part, stones, explosions, bolts, glows, chests, foes: [{ state, state_ms, hp, is_blocked }] }
// optional fields for distinct sounds: dash, stairs_state, heals, chills, shots, rings, is_guard, is_rage
// the states of a foe are FOE_ in dungeon/types.blood
export interface Heard {
  floor: number
  height: number
  swing_ms: number
  is_power: number
  safe_ms: number
  fall_ms: number
  power_part: number
  stones: number
  explosions: number
  bolts: number
  glows?: number
  chests: number
  foes: { state: number; state_ms: number; hp: number; is_blocked?: boolean }[]
  dash?: number
  stairs_state?: number
  rush_state?: number
  heals?: number
  chills?: number
  shots?: number
  rings?: number
  is_guard?: boolean
  is_rage?: boolean
}
export function find_sounds(old: Heard | null, now: Heard) {
  const names = new Set<SoundName>()
  // another room, nothing in it can be compared
  if (!old || old.floor !== now.floor) return names
  if (old.height === 0 && now.height > 0) names.add('jump')
  if (old.height > 0 && now.height === 0) names.add('land')
  if ((now.dash ?? 0) > 0 && (old.dash ?? 0) === 0) names.add('dash')
  if (now.stairs_state === 2 && old.stairs_state !== 2) names.add('stairs_open')
  if ((now.rush_state ?? 0) === 1 && (old.rush_state ?? 0) === 0) names.add('rush_horn')
  if (now.swing_ms < old.swing_ms) names.add(now.is_power ? 'power_strike' : 'swing')
  if (old.power_part > 0 && old.power_part < 1 && now.power_part === 1) names.add('power_ready')
  if (now.fall_ms > 0 && old.fall_ms === 0) names.add('fall')
  else if (now.safe_ms > old.safe_ms) names.add('hurt')
  if (now.explosions > old.explosions) names.add('explosion')
  if (now.bolts > old.bolts) names.add('bolt')
  if ((now.shots ?? 0) > (old.shots ?? 0)) names.add('shot')
  if ((now.rings ?? 0) > (old.rings ?? 0)) names.add('ring')
  if (now.heals !== undefined || now.chills !== undefined || now.is_guard !== undefined || now.is_rage !== undefined) {
    if ((now.heals ?? 0) > (old.heals ?? 0)) names.add('heal')
    if ((now.chills ?? 0) > (old.chills ?? 0)) names.add('chill')
    if (now.is_guard && !old.is_guard) names.add('guard')
    if (now.is_rage && !old.is_rage) names.add('rage')
  } else if (now.glows! > old.glows!) {
    // backwards compatible with callers that only pass combined glows
    names.add('power_ready')
  }
  if (now.stones < old.stones) names.add('stone_pickup')
  if (now.chests > old.chests) names.add('chest_open')
  // dead foes leave the list and new ones join at its end, so the others keep their order
  let i = 0
  for (const was of old.foes) {
    const foe = now.foes[i]
    if (was.state === FOE_DYING && !(foe?.state === FOE_DYING && foe.state_ms >= was.state_ms)) continue
    i++
    if (!foe) break
    if (foe.hp < was.hp) names.add(foe.is_blocked ? 'clank' : 'hit')
    if (foe.state === was.state) continue
    if (foe.state === FOE_WINDUP || foe.state === FOE_SLAM) names.add('monster_windup')
    // a swoop sounds as it takes off, not again as it ends
    if (foe.state === FOE_SWOOP || foe.state === FOE_REST && was.state !== FOE_SWOOP) names.add('monster_attack')
    if (foe.state === FOE_SLAMMED && was.state === FOE_SLAM) names.add('slam')
    if (foe.state === FOE_DYING) names.add('monster_fall')
  }
  if (now.foes.slice(i).some(foe => foe.state === FOE_EMERGE)) names.add('wall_crack')
  return names
}
