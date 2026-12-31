// types of catalog.js, which assets/build_art.py writes. a name without a picture is undefined
export interface Sheet { file: string; cell: number; feet: number; rows: number }
declare const catalog: {
  heroes: Record<string, Sheet | undefined>
  heroes_map: Record<string, Sheet | undefined>
  monsters: Record<string, Sheet>
  items: Record<string, Sheet>
  backgrounds: Record<string, { file: string } | undefined>
}
export default catalog
