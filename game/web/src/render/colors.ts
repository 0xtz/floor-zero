// reads the colors and gradients that Blood packs into numbers
import type { Rgba } from './types.ts'

// Decodes an IEEE 754 binary16 word, preserving ±Infinity and NaN.
export function decodeHalf(word: number) {
  const sign = word & 0x8000 ? -1 : 1
  const exponent = (word >> 10) & 0x1f
  const frac = word & 0x03ff
  if (exponent === 0x1f) return frac ? NaN : sign * Infinity
  if (exponent === 0) return sign * frac * 2 ** -24
  return sign * (1024 + frac) * 2 ** (exponent - 25)
}

function linToSrgbByte(c: number) {
  if (!(c > 0)) return 0
  if (c >= 1) return 255
  const s = c < 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
  return Math.min(255, Math.max(0, Math.round(255 * s)))
}

function decodePremulRgba(data: DataView, off: number): Rgba | null {
  const rawA = decodeHalf(data.getUint16(off + 6, true))
  if (!(rawA > 0) || !Number.isFinite(rawA)) return null
  return [
    linToSrgbByte(decodeHalf(data.getUint16(off, true)) / rawA),
    linToSrgbByte(decodeHalf(data.getUint16(off + 2, true)) / rawA),
    linToSrgbByte(decodeHalf(data.getUint16(off + 4, true)) / rawA),
    Math.min(1, rawA),
  ]
}

function formatRgba(c: Rgba, a = c[3]) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`
}

export function decodePremulColor(data: DataView, off: number) {
  const c = decodePremulRgba(data, off)
  return c ? formatRgba(c) : 'transparent'
}

// Canvas 2D interpolates gradient stops in non-premultiplied sRGB, so a transparent stop must
// carry the other stop's RGB instead of rgba(0,0,0,0) to avoid fading through grey.
export function decodeGradientStops(data: DataView, off0: number, off1: number) {
  const c0 = decodePremulRgba(data, off0)
  const c1 = decodePremulRgba(data, off1)
  if (!c0 && !c1) return ['transparent', 'transparent']
  return [
    c0 ? formatRgba(c0) : formatRgba(c1!, 0),
    c1 ? formatRgba(c1) : formatRgba(c0!, 0),
  ]
}
