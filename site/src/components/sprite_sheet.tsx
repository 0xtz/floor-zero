import { type CSSProperties } from 'react'
import { type SpriteSheetMeta } from '../data/game_data'

export function SpriteSheet({
  sheet,
  alt,
  is_lazy = true,
  is_hero_shadow = false,
  class_name,
}: Readonly<{
  sheet: SpriteSheetMeta
  alt: string
  is_lazy?: boolean
  is_hero_shadow?: boolean
  class_name: string
}>) {
  const sheet_style = {
    '--sprite_cols': sheet.cols,
    '--sprite_rows': sheet.rows,
  } as CSSProperties

  return (
    <div
      className={`sprite_stage ${class_name}`}
      style={sheet_style}
      aria-hidden={alt === '' ? true : undefined}
    >
      {is_hero_shadow ? (
        <div
          className="sprite_shadow"
          style={{ top: `${sheet.feet_ratio * 100}%` }}
        />
      ) : null}
      <div className="sprite_frame">
        <img
          className="sprite_sheet"
          src={sheet.src}
          alt={alt}
          width={sheet.width}
          height={sheet.height}
          loading={is_lazy ? 'lazy' : undefined}
          decoding="async"
        />
      </div>
    </div>
  )
}
