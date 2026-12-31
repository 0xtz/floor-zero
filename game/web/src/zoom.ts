// keeps the camera zoom percent (100 to 200 in steps of 25) in this browser
const STORE_KEY = 'floor_zero_zoom'
export const ZOOM_MIN = 100
export const ZOOM_MAX = 200
export const ZOOM_STEP = 25

const is_valid_zoom = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= ZOOM_MIN && value <= ZOOM_MAX && (value - ZOOM_MIN) % ZOOM_STEP === 0

let zoom = ZOOM_MIN
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY)!)
  if (is_valid_zoom(saved)) zoom = saved
} catch (error) { console.error('zoom:load', error) }

export const get_zoom = () => zoom

export function set_zoom(value: number) {
  if (!is_valid_zoom(value) || value === zoom) return false
  zoom = value
  try { localStorage.setItem(STORE_KEY, JSON.stringify(zoom)) } catch (error) { console.error('zoom:save', error) }
  return true
}
