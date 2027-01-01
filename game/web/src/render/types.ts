// what the painters share: colors, clips and the layers of a frame
import type { Frame, Rect } from '../types.ts'

export type Rgba = [number, number, number, number]
export type Ctx = CanvasRenderingContext2D
export type Layer = 'all' | 'base' | 'overlay'
export interface ClipBox { rect: number[]; radii: number[] | null }
export interface FocusTarget { rect: Rect; overlay: boolean }
// how many shapes of a plane lie in each layer and band
export interface BandScan {
  baseCount: number
  overlayCount: number
  direct: boolean
  baseMaxBand: number
  ovMaxBand: number
  baseCounts: Uint32Array | null
  ovCounts: Uint32Array | null
}
export interface RunsInfo { count: number; minBand: number; maxBand: number; ordered: boolean; present: Uint8Array | null }
export interface Buckets { order: Uint32Array | null; baseFirst: Uint32Array | null; ovFirst: Uint32Array | null }
export type ReadFlags = (data: DataView, off: number) => number
export type Emit = (slot: number, off: number) => void
export interface DrawTargets { baseInk?: Ctx | null; overlayInk?: Ctx | null; showShapes?: boolean; showLabels?: boolean }
export type Draw = (frame: Frame, w: number, h: number, scale: number, targets?: DrawTargets | null) => boolean
export type Renderer = [kind: string, draw: Draw, destroy: () => void]
