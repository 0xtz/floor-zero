// sound effects and music, made from numbers: no audio files. listen to them on /game/sounds.html
// audio.js plays them, this file runs without a browser too
// a sound is a list of layers. a layer slides from one pitch to another while it fades out:
//   wave   square, saw, sine, tri or noise
//   from, to   pitch in Hz. for noise: how bright it is
//   ms, at     length, and when it starts
//   vol        0 to 1
//   rise       ms to fade in, for a whoosh
export const SOUNDS = {
  // moves
  step: [
    { wave: 'noise', from: 900, to: 300, ms: 55, vol: 0.5 },
    { wave: 'sine', from: 110, to: 60, ms: 50, vol: 0.25 },
  ],
  jump: [
    { wave: 'square', from: 190, to: 520, ms: 150, vol: 0.2 },
    { wave: 'noise', from: 800, to: 2600, ms: 130, vol: 0.25, rise: 40 },
  ],
  land: [
    { wave: 'sine', from: 150, to: 45, ms: 120, vol: 0.6 },
    { wave: 'noise', from: 1200, to: 250, ms: 90, vol: 0.5 },
  ],
  // attacks
  swing: [
    { wave: 'noise', from: 5200, to: 900, ms: 170, vol: 0.75, rise: 45 },
    { wave: 'tri', from: 620, to: 180, ms: 120, vol: 0.12, rise: 30 },
  ],
  hit: [
    { wave: 'noise', from: 6500, to: 500, ms: 110, vol: 0.8 },
    { wave: 'square', from: 260, to: 70, ms: 100, vol: 0.35 },
    { wave: 'sine', from: 130, to: 45, ms: 140, vol: 0.6 },
  ],
  power_ready: [
    { wave: 'tri', from: 660, to: 660, ms: 90, vol: 0.35 },
    { wave: 'tri', from: 990, to: 990, ms: 220, at: 80, vol: 0.4 },
  ],
  power_strike: [
    { wave: 'saw', from: 140, to: 620, ms: 130, vol: 0.25, rise: 90 },
    { wave: 'noise', from: 7000, to: 300, ms: 420, at: 110, vol: 0.9 },
    { wave: 'sine', from: 190, to: 32, ms: 480, at: 110, vol: 0.9 },
    { wave: 'square', from: 880, to: 110, ms: 220, at: 110, vol: 0.2 },
  ],
  hurt: [
    { wave: 'saw', from: 330, to: 95, ms: 190, vol: 0.4 },
    { wave: 'noise', from: 2400, to: 400, ms: 100, vol: 0.5 },
  ],
  fall: [
    { wave: 'square', from: 392, to: 370, ms: 170, vol: 0.25 },
    { wave: 'square', from: 311, to: 294, ms: 170, at: 170, vol: 0.25 },
    { wave: 'square', from: 233, to: 90, ms: 620, at: 340, vol: 0.28 },
    { wave: 'sine', from: 90, to: 35, ms: 350, at: 800, vol: 0.6 },
  ],
  // monsters
  monster_windup: [
    { wave: 'saw', from: 75, to: 170, ms: 340, vol: 1, rise: 140 },
    { wave: 'noise', from: 300, to: 1100, ms: 340, vol: 1, rise: 140 },
  ],
  monster_attack: [
    { wave: 'noise', from: 3000, to: 500, ms: 150, vol: 0.7, rise: 25 },
    { wave: 'saw', from: 210, to: 70, ms: 150, vol: 0.35 },
  ],
  monster_fall: [
    { wave: 'square', from: 420, to: 45, ms: 320, vol: 0.28 },
    { wave: 'noise', from: 3500, to: 200, ms: 380, at: 60, vol: 0.55 },
  ],
  wall_crack: [
    { wave: 'noise', from: 3800, to: 700, ms: 60, vol: 0.7 },
    { wave: 'noise', from: 2800, to: 500, ms: 80, at: 130, vol: 0.8 },
    { wave: 'noise', from: 2200, to: 150, ms: 420, at: 270, vol: 0.9 },
    { wave: 'sine', from: 85, to: 35, ms: 450, at: 250, vol: 0.7 },
  ],
  // dungeon
  explosion: [
    { wave: 'noise', from: 5000, to: 90, ms: 850, vol: 1 },
    { wave: 'sine', from: 140, to: 28, ms: 650, vol: 1 },
  ],
  stone_pickup: [
    { wave: 'square', from: 988, to: 988, ms: 65, vol: 0.18 },
    { wave: 'square', from: 1319, to: 1319, ms: 200, at: 65, vol: 0.18 },
  ],
}

const WAVES = {
  square: turn => (turn % 1 < 0.5 ? 1 : -1),
  saw: turn => 2 * (turn % 1) - 1,
  sine: turn => Math.sin(2 * Math.PI * turn),
  tri: turn => 4 * Math.abs((turn % 1) - 0.5) - 1,
}

// the samples of one sound, -1 to 1. pitch 1.05 is a little higher and shorter
export function make_samples(layers, rate, pitch = 1) {
  const end_ms = Math.max(...layers.map(({ at = 0, ms }) => at + ms))
  const out = new Float32Array(Math.ceil(end_ms / 1000 / pitch * rate))
  for (const { wave, from, to, ms, at = 0, vol, rise = 2 } of layers) {
    const start = Math.floor(at / 1000 / pitch * rate)
    const count = Math.floor(ms / 1000 / pitch * rate)
    const rise_count = rise / 1000 / pitch * rate
    let turn = 0
    let soft = 0
    let softer = 0
    for (let i = 0; i < count && start + i < out.length; i++) {
      const part = i / count
      const hz = from * (to / from) ** part * pitch
      let value
      if (wave === 'noise') {
        const keep = 1 - Math.exp(-2 * Math.PI * hz / rate)
        soft += keep * (Math.random() * 2 - 1 - soft)
        softer += keep * (soft - softer)
        // dark noise is quiet noise, this brings it back
        value = softer / Math.sqrt(keep)
      } else {
        value = WAVES[wave](turn)
        turn += hz / rate
      }
      out[start + i] += value * vol * Math.min(1, i / rise_count) * (1 - part) ** 2
    }
  }
  // round off the peaks, a hard cut would crackle
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i])
  return out
}

// music: one bar of 8 steps for each chord. a note rings until the next one, a dot is a rest.
// arp picks notes from the chord, 0 is its lowest
export const MUSIC = {
  town: {
    step_ms: 230,
    chords: ['G2 B3 D4 G4', 'E2 B3 E4 G4', 'C3 G3 C4 E4', 'D3 A3 D4 F#4', 'G2 B3 D4 G4', 'E2 B3 E4 G4', 'A2 C4 E4 A4', 'D3 A3 D4 F#4',
      'C3 G3 C4 E4', 'G2 B3 D4 G4', 'A2 C4 E4 A4', 'E2 B3 E4 G4', 'C3 G3 C4 E4', 'D3 A3 D4 F#4', 'G2 B3 D4 G4', 'G2 B3 D4 G4'],
    arp: { wave: 'tri', vol: 0.16, ms: 420, steps: [1, 2, 3, 2, 1, 2, 3, 2] },
    bass: { wave: 'tri', vol: 0.4, ms: 900, steps: [0, 4] },
    melody: { wave: 'tri', vol: 0.34, notes: `
      B4 . D5 . G4 . A4 B4   G4 . . . E4 . . .   E4 . G4 . C5 . B4 A4   A4 . . . F#4 . . .
      B4 . D5 . G5 . F#5 E5   E5 . B4 . G4 . . .   A4 . C5 . E5 . D5 C5   D5 . . . A4 . . .
      E5 . . D5 C5 . G4 .   D5 . . B4 G4 . . .   C5 . . B4 A4 . E4 .   B4 . . . G4 . . .
      E4 . G4 . C5 . E5 .   D5 . A4 . F#4 . A4 .   G4 . . . B4 . . .   G4 . . . . . . .` },
  },
  dungeon: {
    step_ms: 330,
    chords: ['A2 E3 A3 C4', 'A2 E3 A3 B3', 'F2 C3 A3 C4', 'E2 B2 G#3 B3', 'A2 E3 A3 C4', 'D3 A3 D4 F4', 'F2 C3 A3 C4', 'E2 B2 G#3 B3'],
    arp: { wave: 'sine', vol: 0.2, ms: 1100, steps: [1, , , 2, , , 3, ,] },
    bass: { wave: 'tri', vol: 0.34, ms: 2900, steps: [0] },
    melody: { wave: 'tri', vol: 0.2, notes: `
      . . . . E5 . . .   . . D5 . B4 . . .   . . . . C5 . . .   . . B4 . G#4 . . .
      . . . . A4 . C5 .   F5 . . . D5 . . .   . . C5 . A4 . . .   B4 . . . . . . .` },
  },
  boss: {
    step_ms: 165,
    chords: ['D2 D3 F3 A3', 'D2 D3 F3 A3', 'A#2 D3 F3 A#3', 'C3 E3 G3 C4', 'D2 D3 F3 A3', 'D2 D3 F3 A3', 'G2 D3 G3 A#3', 'A2 C#3 E3 A3'],
    arp: { wave: 'square', vol: 0.07, ms: 150, steps: [1, 2, 3, 2, 1, 2, 3, 2] },
    bass: { wave: 'saw', vol: 0.2, ms: 190, steps: [0, 1, 2, 3, 4, 5, 6, 7] },
    melody: { wave: 'square', vol: 0.12, notes: `
      D5 . . . A4 . D5 .   F5 . E5 . D5 . . .   D5 . . . A#4 . D5 .   E5 . . . C5 . . .
      D5 . . . F5 . A5 .   G5 . F5 . E5 . D5 .   A#4 . D5 . G5 . . .   E5 . . . C#5 . . .` },
    drums: { low: [0, 3, 4], high: [2, 6] },
  },
}

const SEMITONES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }
export function note_hz(note) {
  const semitone = SEMITONES[note.slice(0, -1)]
  if (semitone === undefined) throw Error(`sound: no note ${note}`)
  return 440 * 2 ** ((semitone - 9) / 12 + Number(note.at(-1)) - 4)
}

// one round of the song. the end of it rings on over the start, so the loop has no gap
export function make_music({ step_ms, chords, arp, bass, melody, drums }, rate) {
  const layers = []
  const add = (wave, note, step, ms, vol) => {
    const hz = note_hz(note)
    layers.push({ wave, from: hz, to: hz, at: step * step_ms, ms, vol, rise: 8 })
  }
  chords.forEach((chord, bar) => {
    const notes = chord.split(' ')
    const start = bar * 8
    arp.steps.forEach((pick, i) => add(arp.wave, notes[pick], start + i, arp.ms, arp.vol))
    for (const i of bass.steps) add(bass.wave, notes[0], start + i, bass.ms, bass.vol)
    for (const i of drums?.low ?? []) layers.push({ wave: 'sine', from: 130, to: 42, at: (start + i) * step_ms, ms: 160, vol: 0.45 })
    for (const i of drums?.high ?? []) layers.push({ wave: 'noise', from: 5000, to: 1500, at: (start + i) * step_ms, ms: 110, vol: 0.25 })
  })
  const notes = melody.notes.trim().split(/\s+/)
  notes.forEach((note, i) => {
    if (note === '.') return
    let length = 1
    while (notes[i + length] === '.') length++
    add(melody.wave, note, i, length * step_ms * 1.6, melody.vol)
  })
  const samples = make_samples(layers, rate)
  const out = new Float32Array(Math.round(chords.length * 8 * step_ms / 1000 * rate))
  samples.forEach((value, i) => { out[i % out.length] += value })
  return out
}

// what happened between two frames, as names of SOUNDS. a frame is
// { floor, height, swing_ms, is_power, safe_ms, fall_ms, power_part, stones, explosions, bolts, glows, chests, foes: [{ state, state_ms, hp }] }
// the states of a foe are FOE_ in dungeon.blood
const WINDUP = 2
const REST = 3
const DYING = 4
const EMERGE = 5
export function find_sounds(old, now) {
  const names = new Set()
  // another room, nothing in it can be compared
  if (!old || old.floor !== now.floor) return names
  if (old.height === 0 && now.height > 0) names.add('jump')
  if (old.height > 0 && now.height === 0) names.add('land')
  if (now.swing_ms < old.swing_ms) names.add(now.is_power ? 'power_strike' : 'swing')
  if (old.power_part > 0 && old.power_part < 1 && now.power_part === 1) names.add('power_ready')
  if (now.fall_ms > 0 && old.fall_ms === 0) names.add('fall')
  else if (now.safe_ms > old.safe_ms) names.add('hurt')
  if (now.explosions > old.explosions) names.add('explosion')
  if (now.bolts > old.bolts) names.add('swing')
  // a guard, heal, rage or chill of the hero's skills. the others sound like a hit
  if (now.glows > old.glows) names.add('power_ready')
  if (now.stones < old.stones || now.chests > old.chests) names.add('stone_pickup')
  // dead foes leave the list and new ones join at its end, so the others keep their order
  let i = 0
  for (const was of old.foes) {
    const foe = now.foes[i]
    if (was.state === DYING && !(foe?.state === DYING && foe.state_ms >= was.state_ms)) continue
    i++
    if (!foe) break
    if (foe.hp < was.hp) names.add('hit')
    if (foe.state === was.state) continue
    if (foe.state === WINDUP) names.add('monster_windup')
    if (foe.state === REST) names.add('monster_attack')
    if (foe.state === DYING) names.add('monster_fall')
  }
  if (now.foes.slice(i).some(foe => foe.state === EMERGE)) names.add('wall_crack')
  return names
}
