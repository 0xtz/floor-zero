// draws the hero and the monster inside the slot blood reserves with v.surface.
// blood picks the move (see the ANIM_ constants in floor_zero_ui.blood), this file only plays it.
const SCALE = 3
const LUNGE = 90
const HERO = { file: 'hero.png', cell: 50, feet: 44, rows: { idle: 0, step: 2, attack: 3, hurt: 4, fall: 5 } }
const foe_sheet = (file, cell, feet) => ({ file, cell, feet, rows: { idle: 0, attack: 1, hurt: 2, fall: 3 } })
// index = floor, 0 = nobody. cell and feet are real pixels in the png
const FOES = [
  null,
  foe_sheet('cave_slime.png', 50, 44),
  foe_sheet('bone_rat.png', 50, 44),
  foe_sheet('tunnel_goblin.png', 50, 44),
  foe_sheet('stone_golem.png', 64, 61),
  foe_sheet('deep_wraith.png', 64, 60),
]
for (const sheet of FOES) if (sheet) new Image().src = `./${sheet.file}`

const wait = ms => new Promise(done => setTimeout(done, ms))
const box = document.createElement('div')
box.id = 'stage'
box.setAttribute('aria-hidden', 'true')

function make_actor() {
  const el = document.createElement('div')
  el.className = 'sprite'
  box.append(el)
  let sheet = null
  let running = []
  const stop = () => { for (const a of running) a.cancel(); running = [] }
  return {
    show(next) {
      el.hidden = !next
      if (next === sheet) return
      stop()
      sheet = next
      if (!sheet) return
      const size = sheet.cell * SCALE
      Object.assign(el.style, {
        width: `${size}px`,
        height: `${size}px`,
        bottom: `${(sheet.feet - sheet.cell) * SCALE}px`,
        backgroundImage: `url('./${sheet.file}')`,
        backgroundSize: `${4 * size}px auto`,
        backgroundPositionY: '0px',
      })
    },
    stop,
    // plays one sheet row while sliding along `path` (px from the resting place)
    async play(row, ms, { path = [0, 0], reverse = false, loops = 1 } = {}) {
      if (!sheet) return
      const size = sheet.cell * SCALE
      el.style.backgroundPositionY = `${-sheet.rows[row] * size}px`
      const poses = el.animate(
        { backgroundPositionX: ['0px', `${-3 * size}px`] },
        { duration: ms, iterations: loops, easing: 'steps(4, jump-none)', direction: reverse ? 'reverse' : 'normal', fill: 'forwards' },
      )
      const move = el.animate(
        { transform: path.map(x => `translateX(${x}px)`) },
        { duration: Number.isFinite(loops) ? ms * loops : 1, fill: 'forwards' },
      )
      stop()
      running = [poses, move]
      try { await poses.finished } catch {}
    },
  }
}

const hero = make_actor()
const foe = make_actor()
hero.show(HERO)
foe.show(null)

const idle = actor => { actor.play('idle', 1200, { loops: Infinity }) }
// the step-back row in reverse: the sheet's own walk row drops the sword
const walk_in = () => hero.play('step', 400, { path: [-200, 0], reverse: true, loops: 2 })
const walk_out = () => hero.play('step', 400, { path: [0, box.clientWidth], reverse: true, loops: 3 })
const back_out = () => hero.play('step', 300, { path: [0, -200], loops: 2 })
// one side lunges and the other reacts halfway through the swing
const hit = (from, to, side, reaction, ms) => Promise.all([
  from.play('attack', 500, { path: [0, side * LUNGE, side * LUNGE, 0] }),
  wait(200).then(() => to(reaction, ms)),
])

// index = the ANIM_ number blood sends. `alive` stops an old move once a newer one starts
const MOVES = [
  [],
  [walk_out, (_, next) => { foe.show(next); idle(foe) }, walk_in],
  [alive => hit(hero, alive(foe), 1, 'fall', 900)],
  [alive => hit(hero, alive(foe), 1, 'hurt', 400), () => idle(hero), alive => hit(foe, alive(hero), -1, 'hurt', 400)],
  [alive => hit(hero, alive(foe), 1, 'hurt', 400), () => idle(hero), alive => hit(foe, alive(hero), -1, 'fall', 900), () => wait(700)],
  [back_out, () => foe.show(null), walk_in],
  [alive => hit(foe, alive(hero), -1, 'hurt', 400), () => idle(foe), back_out, () => foe.show(null), walk_in],
  [alive => hit(foe, alive(hero), -1, 'fall', 900), () => wait(700)],
]
const ANIM_WALK = 1
const ANIM_WIN = 2

let token = 0
async function run(anim, before, now) {
  const my = ++token
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    hero.stop()
    foe.stop()
    foe.show(now)
    return
  }
  // a fast click can cut a move short, so start from the monster this move is about.
  // when it is already beaten (before is null) its remains stay until the hero leaves.
  if (anim !== ANIM_WALK && before) {
    foe.show(before)
    idle(foe)
  }
  const alive = actor => async (row, ms) => { if (my === token) await actor.play(row, ms) }
  for (const step of MOVES[anim] ?? []) {
    await step(alive, now)
    if (my !== token) return
  }
  idle(hero)
  if (now || anim !== ANIM_WIN) foe.show(now)
  if (now) idle(foe)
}

let last_state = -1
let last_foe = null
// state = play count * 64 + monster floor (0 = none) * 8 + move number,
// so the same move twice in a row still replays
export function update_stage(slot, state) {
  if (!slot?.visible) { box.hidden = true; return }
  if (!box.isConnected) document.getElementById('surface').append(box)
  box.hidden = false
  const [x, y, w, h] = slot.rect
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  if (state === last_state) return
  last_state = state
  const now = FOES[Math.floor(state / 8) % 8] ?? null
  run(state % 8, last_foe, now)
  last_foe = now
}
