// fixed title list, same order as TITLES in game/content/titles.blood (web/src/same_numbers.test.ts checks it)
export const TITLE_NAMES = [
  'Slime Sweeper',
  'Untouched',
  'Fast Feet',
  'Empty Pockets',
  'Fang Collector',
  'Deep Walker',
] as const

export const MIN_RECORD_TENTHS = 50

export function title_name_for(chosen: number | null | undefined): string | null {
  if (typeof chosen !== 'number' || !Number.isInteger(chosen)) return null
  if (chosen < 1 || chosen > TITLE_NAMES.length) return null
  return TITLE_NAMES[chosen - 1] ?? null
}

export function format_tenths(tenths: number | null | undefined): string {
  if (typeof tenths !== 'number' || !Number.isInteger(tenths) || tenths <= 0) return '—'
  const t = tenths % 10
  const total_secs = Math.floor(tenths / 10)
  if (total_secs < 60) return `${total_secs}.${t}s`
  const mins = Math.floor(total_secs / 60)
  const secs = total_secs % 60
  return `${mins}:${secs < 10 ? '0' : ''}${secs}.${t}`
}
