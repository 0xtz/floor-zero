import { Link, createFileRoute } from '@tanstack/react-router'
import { FloorsBand, DeathBand } from '../components/about/dungeon'
import { FriendsBand } from '../components/about/friends'
import { GuildBand, HelpersBand } from '../components/about/guild'
import { HeroBand } from '../components/about/hero'
import { IdeaBand, KeysBand } from '../components/about/how_to_play'
import { TitlesBand, SavingBand } from '../components/about/titles_saving'
import { sec } from '../components/about/parts'
import { GearSection } from '../components/gear_section'
import { LoopSection } from '../components/loop_section'
import { PlayCtaSection } from '../components/play_cta_section'
import { SiteFooter } from '../components/site_footer'
import { SkillsSection } from '../components/skills_section'
import { route_seo } from '../lib/seo'
import { POWER_MS } from '../shared/blood_numbers'

const TITLE = 'About the game · Floor Zero'
const DESCRIPTION =
  'How Floor Zero works in simple words: keys, hero, skills, 10 floors, the Guild, helpers, playing with friends, titles and saving. With all the numbers.'

export const Route = createFileRoute('/about')({
  head: () => route_seo({ title: TITLE, description: DESCRIPTION, path: '/about' }),
  component: AboutPage,
})

const TOC = [
  ['idea', 'What the game is'],
  ['loop', 'How a run works'],
  ['keys', 'Keys'],
  ['hero', 'Your hero'],
  ['skills', 'Skills you earn'],
  ['floors', 'The 10 floors'],
  ['death', 'Death and going home'],
  ['guild', 'The Guild'],
  ['gear', 'Gear and items'],
  ['helpers', 'Helpers for hire'],
  ['friends', 'Playing with friends'],
  ['titles', 'Titles and best times'],
  ['saving', 'Saving'],
] as const

function AboutPage() {
  return (
    <>
      <header className="band about_head">
        <div className="section_inner about_text">
          <nav className="about_nav" aria-label="Main">
            <Link className="topbar_brand" to="/">
              Floor Zero
            </Link>
            <div className="about_nav_links">
              <Link className="topbar_anchor" to="/">
                Home
              </Link>
              <a className="btn_primary_sm" href="/game">
                Play
              </a>
            </div>
          </nav>
          <h1 className="section_heading about_title">About the game</h1>
          <p className="section_intro">
            This page tells you how Floor Zero works. Read the first parts, then play. Come back when you want to look up a number.
          </p>
          <nav aria-label="On this page">
            <ol className="about_toc">
              {TOC.map(([id, name]) => (
                <li key={id}>
                  <a href={`#${id}`}>{name}</a>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </header>

      <main>
        <IdeaBand />
        <LoopSection />
        <KeysBand />
        <HeroBand />
        <SkillsSection>
          <ul className="about_list">
            <li>You earn these skills for ever. Dying does not take them away.</li>
            <li>
              Tough Skin takes 2 more off every hit, on top of your Defense. A hit still does at least a quarter of the monster&apos;s Attack.
            </li>
            <li>
              Power Strike hits all monsters close around you. After each use it waits {sec(POWER_MS)} seconds. The Power Ring cuts that wait in half. A Blue Potion makes it ready at once.
            </li>
            <li>Kills of your helpers do not count for Power Strike.</li>
            <li>To run away, take the south door or read a Scroll while a monster is after you.</li>
          </ul>
        </SkillsSection>
        <FloorsBand />
        <DeathBand />
        <GuildBand />
        <GearSection is_full />
        <HelpersBand />
        <FriendsBand />
        <TitlesBand />
        <SavingBand />
        <PlayCtaSection />
      </main>
      <SiteFooter />
    </>
  )
}
