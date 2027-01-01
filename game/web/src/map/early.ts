// a short tap on hit, Power Strike or jump counts as held for a moment, so one just before a swing ends is not lost.
// shorter than a swing and a jump, so one tap never does two
import { HOLDS_JUMP, HOLDS_POWER, HOLDS_SWING } from '../../../../site/src/shared/blood_numbers.ts'

export const EARLY_MS = 120
const EARLY = [HOLDS_SWING, HOLDS_POWER, HOLDS_JUMP]
const until = [0, 0, 0]

export function press_early(bits: number, now: number) {
  EARLY.forEach((bit, i) => { if (bits & bit) until[i] = now + EARLY_MS })
}
export const early_bits = (now: number) => EARLY.reduce((bits, bit, i) => now < until[i] ? bits | bit : bits, 0)
export const forget_early = () => { until.fill(0) }
