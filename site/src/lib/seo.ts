// shared seo constants and head helpers for all site routes

export const SITE_URL = 'https://floor-zero.0xtz.me'
export const SITE_NAME = 'Floor Zero'
export const DEFAULT_TITLE = 'Floor Zero — Browser Pixel-Art Dungeon RPG'
export const DEFAULT_DESCRIPTION =
  'Floor Zero is a browser pixel-art dungeon RPG. Fight monsters, grab magic stones, sell them at the Guild, buy gear, and go deeper.'
export const OG_IMAGE_URL = `${SITE_URL}/og.png`
export const OG_IMAGE_WIDTH = '1200'
export const OG_IMAGE_HEIGHT = '630'
export const OG_IMAGE_ALT =
  'Floor Zero — top-down pixel-art dungeon RPG set in the Deep Caves'
export const THEME_COLOR = '#10191c'

export function page_url(path: string): string {
  if (path === '/') return `${SITE_URL}/`
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

export function route_seo({
  title,
  description = DEFAULT_DESCRIPTION,
  path,
  is_no_index = false,
}: Readonly<{
  title: string
  description?: string
  path: string
  is_no_index?: boolean
}>) {
  const canonical = page_url(path)
  const meta: Array<Record<string, string>> = [
    { title },
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: canonical },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
  ]

  if (is_no_index) {
    meta.push({ name: 'robots', content: 'noindex, nofollow' })
  }

  return {
    meta,
    links: [{ rel: 'canonical', href: canonical }],
  }
}
