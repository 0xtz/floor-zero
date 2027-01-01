// how the camera follows the hero, and how it shakes. no page in here, see hit_feel.test.ts
const FOLLOW_MS = 100 // how far behind it is, as the time he takes to walk that way
const LOOK_MS = 350
export const LOOK_PX = 36
// farther than this in one frame is no walk
const JUMP_PX = 96

export interface Follow {
  at: number
  // the hero a frame ago
  x: number
  y: number
  view_w: number
  view_h: number
  // from the hero to the middle of the screen
  off_x: number
  off_y: number
  look_x: number
  look_y: number
  // the same in whole pixels
  shown_x: number
  shown_y: number
}
export const new_follow = (): Follow => ({ at: 0, x: 0, y: 0, view_w: 0, view_h: 0, off_x: 0, off_y: 0, look_x: 0, look_y: 0, shown_x: 0, shown_y: 0 })

// whole pixels, that change only when clearly past the next one, or it would tremble
const whole = (shown: number, at: number) => Math.abs(at - shown) > 0.6 ? Math.round(at) : shown

// `snap` puts the camera on him at once: another room or a still picture
export function follow(f: Follow, now: number, x: number, y: number, view_w: number, view_h: number, snap: boolean) {
  const ms = now - f.at
  const walk_x = x - f.x
  const walk_y = y - f.y
  const far = Math.hypot(walk_x, walk_y)
  if (snap || view_w !== f.view_w || view_h !== f.view_h || far > JUMP_PX) {
    f.off_x = f.off_y = f.look_x = f.look_y = f.shown_x = f.shown_y = 0
  } else if (ms > 0) {
    const look = far > 0 ? LOOK_PX / far : 0
    const turn = Math.exp(-ms / LOOK_MS)
    f.look_x = walk_x * look + (f.look_x - walk_x * look) * turn
    f.look_y = walk_y * look + (f.look_y - walk_y * look) * turn
    // his step counts as made in the middle of the frame, so every frame rate lags the same
    const ease = Math.exp(-ms / FOLLOW_MS)
    const half = Math.sqrt(ease)
    f.off_x = f.look_x + (f.off_x - f.look_x) * ease - walk_x * half
    f.off_y = f.look_y + (f.off_y - f.look_y) * ease - walk_y * half
    f.shown_x = whole(f.shown_x, f.off_x)
    f.shown_y = whole(f.shown_y, f.off_y)
  }
  Object.assign(f, { at: now, x, y, view_w, view_h })
}

export interface Shake { at: number; px: number; ms: number }
export const new_shake = (): Shake => ({ at: -Infinity, px: 0, ms: 1 })
const shake_px = ({ at, px, ms }: Shake, now: number) => px * Math.max(0, 1 - (now - at) / ms)

// a weaker one does not cut a stronger one short
export function add_shake(shake: Shake, now: number, px: number, ms: number) {
  if (px >= shake_px(shake, now)) Object.assign(shake, { at: now, px, ms })
}

export function shake_offset(shake: Shake, now: number): [number, number] {
  const px = shake_px(shake, now)
  const since = now - shake.at
  return px > 0 ? [Math.round(px * Math.cos(since / 13)), Math.round(px * Math.sin(since / 9))] : [0, 0]
}
