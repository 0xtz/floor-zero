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

export const Route = createFileRoute('/')({
  head: () => ({
    links: [
      {
        rel: 'preload',
        as: 'image',
        href: '/game/art/maps/deep_caves.webp',
        fetchPriority: 'high',
      },
    ],
  }),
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
