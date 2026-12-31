// draws the hero resting in town, inside the slot blood reserves with v.surface
import catalog from '../art/catalog.js'
import type { SurfaceSlot } from './types.ts'

const SCALE = 3
const GROUND = 9 // px between the feet and the bottom edge, so the hero stands on the path

const box = document.createElement('div')
box.id = 'stage'
box.setAttribute('aria-hidden', 'true')
const hero = document.createElement('div')
hero.className = 'sprite'
box.append(hero)

export function update_stage(slot: SurfaceSlot | undefined, hero_name: string, background_name: string) {
  if (!slot?.visible) { box.hidden = true; return }
  const [x, y, w, h] = slot.rect
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  box.hidden = false
  if (box.isConnected) return
  document.getElementById('surface')!.append(box)
  const sheet = catalog.heroes[hero_name]
  const background = catalog.backgrounds[background_name]
  if (!sheet || !background) { console.error(`stage: no art for ${hero_name} or ${background_name}, add the image and run ./run.sh art`); return }
  const size = sheet.cell * SCALE
  box.style.backgroundImage = `url('./art/${background.file}')`
  Object.assign(hero.style, {
    width: `${size}px`,
    height: `${size}px`,
    bottom: `${(sheet.feet - sheet.cell) * SCALE + GROUND}px`,
    backgroundImage: `url('./art/${sheet.file}')`,
    backgroundSize: `${4 * size}px auto`,
  })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  hero.animate(
    { backgroundPositionX: ['0px', `${-3 * size}px`] },
    { duration: 1200, iterations: Infinity, easing: 'steps(4, jump-none)' },
  )
}
