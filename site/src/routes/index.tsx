import { createFileRoute } from '@tanstack/react-router'
import { AccountSection } from '../components/account_section'
import { CavesSection } from '../components/caves_section'
import { GearSection } from '../components/gear_section'
import { HeroSection } from '../components/hero_section'
import { LoopSection } from '../components/loop_section'
import { PlayCtaSection } from '../components/play_cta_section'
import { SiteFooter } from '../components/site_footer'
import { SkillsSection } from '../components/skills_section'
import { TownSection } from '../components/town_section'
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, OG_IMAGE_URL, SITE_NAME, SITE_URL, route_seo } from '../lib/seo'

const HOME_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'VideoGame',
  name: SITE_NAME,
  description: DEFAULT_DESCRIPTION,
  url: `${SITE_URL}/`,
  image: OG_IMAGE_URL,
  genre: ['Action RPG', 'Dungeon Crawler'],
  gamePlatform: 'Web Browser',
  applicationCategory: 'Game',
  operatingSystem: 'Any',
  playMode: ['SinglePlayer', 'CoOp'],
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
})

export const Route = createFileRoute('/')({
  head: () => {
    const seo = route_seo({ title: DEFAULT_TITLE, path: '/' })
    return {
      meta: seo.meta,
      links: [
        ...seo.links,
        {
          rel: 'preload',
          as: 'image',
          href: '/game/art/maps/deep_caves.webp',
          fetchPriority: 'high',
        },
      ],
      scripts: [
        {
          type: 'application/ld+json',
          children: HOME_JSON_LD,
        },
      ],
    }
  },
  component: HomePage,
})

function HomePage() {
  return (
    <>
      <main>
        <HeroSection />
        <LoopSection />
        <TownSection />
        <CavesSection />
        <GearSection />
        <SkillsSection />
        <AccountSection />
        <PlayCtaSection />
      </main>
      <SiteFooter />
    </>
  )
}
