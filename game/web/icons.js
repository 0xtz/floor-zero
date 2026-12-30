// draws the pictures inside the slots blood reserves: items (ICON_SLOTS + place in SHOP) and heroes (LOOK_SLOTS and BIG_LOOK_SLOTS + place in LOOKS)
import { AVATARS } from './account.js'
import catalog from './art/catalog.js'

const FIRST_SLOT = 100
const COLUMNS = 4
// shop.jpg, shop_1.jpg, then shop_2.jpg, row by row. an item without a picture stays empty
const pictures = Object.values(catalog.items ?? {}).flatMap(({ file, rows }) =>
  Array.from({ length: COLUMNS * rows }, (_, i) => ({ file, rows, col: i % COLUMNS, row: Math.floor(i / COLUMNS) })))
// the Fang Blade has no picture of its own, it borrows the one of the Magic Sword
pictures[20] = pictures[3]
// the first cell of the walking sheet, he looks at the player
const FIRST_LOOK_SLOT = 200
const FIRST_BIG_LOOK_SLOT = 300
Object.keys(AVATARS).forEach((id, i) => {
  const sheet = catalog.heroes_map[id]
  if (sheet) pictures[FIRST_LOOK_SLOT - FIRST_SLOT + i] = pictures[FIRST_BIG_LOOK_SLOT - FIRST_SLOT + i] = { file: sheet.file, rows: sheet.rows, col: 0, row: 0 }
})
const icons = []

export function update_icons(surfaces) {
  for (const el of icons) if (el) el.hidden = true
  for (const { slotId, visible, rect: [x, y, w, h], clip: [, clip_y, , clip_h] } of surfaces) {
    const picture = pictures[slotId - FIRST_SLOT]
    if (!picture || !visible) continue
    const { file, rows, col, row } = picture
    const el = icons[slotId - FIRST_SLOT] ??= document.createElement('div')
    el.className = 'item_icon'
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
      backgroundImage: `url('./art/${file}')`,
      backgroundSize: `${COLUMNS * w}px ${rows * h}px`,
      imageRendering: slotId >= FIRST_LOOK_SLOT ? 'pixelated' : '',
      backgroundPosition: `${-col * w}px ${-row * h}px`,
      // cut at the edge of the scrolling list. outside a list there is no clip, its size is 0
      clipPath: clip_h ? `inset(${Math.max(0, clip_y - y)}px 0 ${Math.max(0, y + h - clip_y - clip_h)}px)` : '',
    })
    el.hidden = false
    if (!el.isConnected) document.getElementById('surface').append(el)
  }
}
