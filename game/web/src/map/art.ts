// pictures: loading them, and showing one cell of a sheet
import catalog, { type Sheet } from '../../art/catalog.js'

const SCALE = 2

// kept, or the browser drops them and the first swing or step shows nothing for a moment
const loaded: HTMLImageElement[] = []
export const preload = (file: string) => { loaded.push(Object.assign(new Image(), { src: `./art/${file}` })) }
// defer monster and shop sheets until the browser is idle so town boot isn't blocked by ~1 MB of images
const preload_later = () => {
  for (const { file } of Object.values(catalog.monsters)) preload(file)
  preload(catalog.items.shop_2.file)
}
if (typeof requestIdleCallback === 'function') requestIdleCallback(preload_later, { timeout: 1500 })
else setTimeout(preload_later, 200)
export const map_url = (name: string) => `url('./art/maps/${name}.webp')`

export const find_sheet = (kind: 'heroes_map' | 'monsters', name: string) => {
  if (!catalog[kind][name]) console.error(`map: no art for ${kind}/${name}, add the image and run ./run.sh art`)
  return catalog[kind][name]
}
export const paint = (el: HTMLElement, { file, cell }: Pick<Sheet, 'file' | 'cell'>, scale = SCALE) => Object.assign(el.style, {
  width: `${cell * scale}px`,
  height: `${cell * scale}px`,
  backgroundImage: `url('./art/${file}')`,
  backgroundSize: `${4 * cell * scale}px auto`,
})
