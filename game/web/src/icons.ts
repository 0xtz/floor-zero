// draws the pictures inside the slots blood reserves: items (ICON_SLOTS + place in SHOP) , heroes (LOOK_SLOTS and BIG_LOOK_SLOTS + place in LOOKS)
// and badges (BADGE_SLOTS + place in badges.jpg)
import { AVATAR_OPTIONS } from '../../../site/src/shared/avatars.ts'
import catalog, { type Sheet } from '../art/catalog.js'
import type { SurfaceSlot } from './types.ts'

interface Picture { file: string; rows: number; col: number; row: number }

const FIRST_SLOT = 100
const COLUMNS = 4
// shop.jpg, shop_1.jpg, then shop_2.jpg, row by row. an item without a picture stays empty
const cut = ({ file, rows }: Sheet): Picture[] => Array.from({ length: COLUMNS * rows }, (_, i) => ({ file, rows, col: i % COLUMNS, row: Math.floor(i / COLUMNS) }))
const { badges, ...shop } = catalog.items
const pictures = Object.values(shop).flatMap(cut)
// the Fang Blade has no picture of its own, it borrows the one of the Magic Sword
pictures[20] = pictures[3]
// the first cell of the walking sheet, he looks at the player
const FIRST_LOOK_SLOT = 200
const FIRST_BIG_LOOK_SLOT = 300
AVATAR_OPTIONS.forEach(({ id }, i) => {
  const sheet = catalog.heroes_map[id]
  if (sheet) pictures[FIRST_LOOK_SLOT - FIRST_SLOT + i] = pictures[FIRST_BIG_LOOK_SLOT - FIRST_SLOT + i] = { file: sheet.file, rows: sheet.rows, col: 0, row: 0 }
})
const FIRST_BADGE_SLOT = 400
cut(badges).forEach((picture, i) => { pictures[FIRST_BADGE_SLOT - FIRST_SLOT + i] = picture })
// a hero leaves about a tenth of his cell empty: cut most of it off, the feet stay near the bottom edge
const LOOK_ZOOM = 1.1
const LOOK_TOP = 0.075
const icons: (HTMLElement | undefined)[] = []

export function update_icons(surfaces: SurfaceSlot[]) {
  for (const el of icons) if (el) el.hidden = true
  for (const { slotId, visible, rect: [x, y, w, h], clip: [, clip_y, , clip_h] } of surfaces) {
    const picture = pictures[slotId - FIRST_SLOT]
    if (!picture || !visible) continue
    const { file, rows, col, row } = picture
    const is_look = slotId >= FIRST_LOOK_SLOT && slotId < FIRST_BADGE_SLOT
    const cell_w = is_look ? h * LOOK_ZOOM : w
    const cell_h = is_look ? cell_w : h
    const left = is_look ? (w - cell_w) / 2 : 0
    const top = is_look ? -LOOK_TOP * cell_h : 0
    const el = icons[slotId - FIRST_SLOT] ??= document.createElement('div')
    el.className = 'item_icon'
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
      backgroundImage: `url('./art/${file}')`,
      backgroundSize: `${COLUMNS * cell_w}px ${rows * cell_h}px`,
      imageRendering: is_look ? 'pixelated' : '',
      backgroundPosition: `${left - col * cell_w}px ${top - row * cell_h}px`,
      // cut at the edge of the scrolling list. outside a list there is no clip, its size is 0
      clipPath: clip_h ? `inset(${Math.max(0, clip_y - y)}px 0 ${Math.max(0, y + h - clip_y - clip_h)}px)` : '',
    })
    el.hidden = false
    if (!el.isConnected) document.getElementById('surface')!.append(el)
  }
}
