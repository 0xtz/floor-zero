import { type ItemSpriteRef } from '../data/game_data'

export function ItemSprite({
  icon,
  size_px,
  alt,
  is_lazy = true,
}: Readonly<{
  icon: ItemSpriteRef
  size_px: number
  alt: string
  is_lazy?: boolean
}>) {
  return (
    <div
      className="item_frame"
      style={{ width: size_px, height: size_px }}
      aria-hidden={alt === '' ? true : undefined}
    >
      <img
        className="item_sheet"
        src={`/game/art/items/${icon.file}`}
        alt={alt}
        width={icon.sheet_width}
        height={icon.sheet_height}
        loading={is_lazy ? 'lazy' : undefined}
        decoding="async"
        style={{
          width: icon.cols * size_px,
          height: icon.rows * size_px,
          transform: `translate(${-icon.col * size_px}px, ${-icon.row * size_px}px)`,
        }}
      />
    </div>
  )
}
