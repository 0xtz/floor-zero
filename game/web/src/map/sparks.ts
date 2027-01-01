// small squares that fly away from the hero where a monster is hit, cold ones off armour. a fixed set, used again and again
import { make, world } from './elements.ts'

const SPARK_MS = 250
const SPARK_PX = 44 // how far the fastest one flies
const SPREAD = 1.9 // radians
const pool = Array.from({ length: 24 }, () => ({ el: null as HTMLElement | null, born: -Infinity, is_cold: false, x: 0, y: 0, way_x: 0, way_y: 0 }))
let next = 0

export function burst(now: number, x: number, y: number, from_x: number, from_y: number, count: number, is_cold = false) {
  const to = Math.atan2(y - from_y, x - from_x)
  for (let i = 0; i < count; i++) {
    const spark = pool[next++ % pool.length]
    const way = to + (i / (count - 1) - 0.5) * SPREAD
    const far = SPARK_PX * (0.5 + Math.random() / 2)
    Object.assign(spark, { born: now, is_cold, x, y, way_x: Math.cos(way) * far, way_y: Math.sin(way) * far })
  }
}

export function draw_sparks(now: number) {
  for (const spark of pool) {
    const part = (now - spark.born) / SPARK_MS
    if (part >= 1) {
      if (spark.el) spark.el.hidden = true
      continue
    }
    spark.el ??= make(world, 'map_spark')
    // fast at first
    const gone = 1 - (1 - part) ** 2
    spark.el.hidden = false
    spark.el.classList.toggle('is_cold', spark.is_cold)
    spark.el.style.transform = `translate(${Math.round(spark.x + spark.way_x * gone)}px, ${Math.round(spark.y + spark.way_y * gone)}px)`
    spark.el.style.opacity = String(1 - part * part)
  }
}

export const clear_sparks = () => { for (const spark of pool) spark.born = -Infinity }
