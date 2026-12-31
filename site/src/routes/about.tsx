import { type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { GearSection } from '../components/gear_section'
import { LoopSection } from '../components/loop_section'
import { PlayCtaSection } from '../components/play_cta_section'
import { SiteFooter } from '../components/site_footer'
import { SkillsSection } from '../components/skills_section'
import { SpriteSheet } from '../components/sprite_sheet'
import {
  CAVE_FLOORS,
  HELPER_RANKS,
  HELPER_ROLES,
  HELPER_ROLE_OF,
  HERO_START,
  MONSTERS,
  SAFE_FLOOR,
  TITLE_RULES,
  xp_needed,
  type MonsterArtName,
} from '../data/game_data'
import { AVATAR_OPTIONS, get_hero_skills } from '../shared/avatars'
import * as RULES from '../shared/blood_numbers'
import { CODE_LENGTH, LOST_AFTER_MS, LOST_HOME_MS, MIN_PLAYERS } from '../shared/party_protocol'

const TITLE = 'About the game · Floor Zero'
const DESCRIPTION =
  'How Floor Zero works in simple words: keys, hero, skills, 10 floors, the Guild, helpers, playing with friends, titles and saving. With all the numbers.'

export const Route = createFileRoute('/about')({
  head: () => ({
    meta: [{ title: TITLE }, { name: 'description', content: DESCRIPTION }],
  }),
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

const sec = (ms: number) => ms / 1000

function Band({ id, title, alt = false, children }: Readonly<{ id: string; title: string; alt?: boolean; children: ReactNode }>) {
  return (
    <section id={id} className={alt ? 'band about_band about_band_alt' : 'band about_band'} aria-labelledby={`${id}_title`}>
      <div className="section_inner about_text">
        <h2 id={`${id}_title`} className="section_heading">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

function Table({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="about_scroll">
      <table className="about_table" aria-label={label}>
        {children}
      </table>
    </div>
  )
}

function Keys({ keys }: Readonly<{ keys: readonly string[] }>) {
  return (
    <>
      {keys.map((key, i) => (
        <span key={key}>
          {i > 0 ? ' or ' : ''}
          <kbd>{key}</kbd>
        </span>
      ))}
    </>
  )
}

const KEYS: readonly (readonly [readonly string[], string])[] = [
  [['Arrows', 'W A S D'], 'Walk.'],
  [['X', 'J'], 'Hit the monsters in front of you. You can hold the key.'],
  [['C', 'K'], 'Power Strike, after you have earned it.'],
  [['Space'], `Jump. In the air nothing can hit you. The next jump is ready after ${sec(RULES.JUMP_WAIT_MS)} seconds.`],
  [['V'], 'The first skill of your hero.'],
  [['Z'], `The second skill of your hero, from level ${RULES.SECOND_SKILL_LEVEL}.`],
  [['H'], 'Drink a Potion.'],
  [['G'], 'Drink a Big Potion.'],
  [['B'], 'Put down a Bomb.'],
  [['F'], 'Shoot a fire bolt (Spell Book).'],
  [['E'], 'Drink a Blue Potion.'],
  [['R'], 'Read a Scroll. It takes you home.'],
  [['X', 'Enter'], 'In town: go into the Guild, and press the button you chose in a list.'],
  [['Arrows', 'W A S D'], 'In a list of the Guild: choose. X buys or sells.'],
  [['I'], 'Your hero sheet: stats, stat points, titles and best times.'],
  [['O'], 'Settings: sound, music, zoom, your hero and your account.'],
  [['M'], 'Sound on or off.'],
  [['Esc'], 'Close a window. With no window open and playing alone, it pauses the game.'],
  [['Tab'], 'Jump from button to button.'],
]

function monster_cells(art: MonsterArtName) {
  const m = MONSTERS[art]
  return (
    <>
      <td>
        <span className="about_who">
          <SpriteSheet sheet={m.sheet} alt="" class_name="about_monster" />
          {m.name}
        </span>
      </td>
      <td className="num">{m.hp}</td>
      <td className="num">{m.attack}</td>
      <td className="num">{m.speed}</td>
      <td className="num">{m.xp}</td>
      <td className="num">{m.stone_gold}</td>
    </>
  )
}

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
              <a className="btn_primary_sm" href="/game/index.html">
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
        <Band id="idea" title="What the game is">
          <p>
            Floor Zero is a small game for your browser. You play on a laptop, with the keyboard.
          </p>
          <p>
            You are a hero at level 0. You go down into the Deep Caves. They have 10 floors. You fight monsters in real time. The monsters drop magic stones.
            You sell the stones at the Guild for gold. You buy better gear. You get stronger and you go deeper.
          </p>
          <p>
            You win when you beat the boss on floor 10. You can play alone, with helpers you hire at the Guild, or with 2 friends.
          </p>
        </Band>

        <LoopSection />

        <Band id="keys" title="Keys" alt>
          <p>You need a keyboard. Two keys can often do the same thing, so pick the ones that fit your hands.</p>
          <Table label="Keys">
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">What it does</th>
              </tr>
            </thead>
            <tbody>
              {KEYS.map(([keys, what]) => (
                <tr key={`${keys.join()}${what}`}>
                  <th scope="row">
                    <Keys keys={keys} />
                  </th>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Band>

        <Band id="hero" title="Your hero">
          <p>
            Your hero has 4 numbers. At level 0 they are small. They grow when you level up and when you buy gear.
          </p>
          <Table label="Hero stats">
            <thead>
              <tr>
                <th scope="col">Stat</th>
                <th scope="col" className="num">
                  At level 0
                </th>
                <th scope="col" className="num">
                  Each level
                </th>
                <th scope="col">What it does</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">HP</th>
                <td className="num">{HERO_START.hp}</td>
                <td className="num">+5</td>
                <td>Your life. At 0 you fall.</td>
              </tr>
              <tr>
                <th scope="row">Attack</th>
                <td className="num">{HERO_START.attack}</td>
                <td className="num">+1</td>
                <td>The damage of one hit.</td>
              </tr>
              <tr>
                <th scope="row">Defense</th>
                <td className="num">{HERO_START.defense}</td>
                <td className="num">+1</td>
                <td>Takes damage off every hit you get. A hit always does at least a quarter of the monster&apos;s Attack.</td>
              </tr>
              <tr>
                <th scope="row">Speed</th>
                <td className="num">{HERO_START.speed}</td>
                <td className="num">+1</td>
                <td>How fast you walk.</td>
              </tr>
            </tbody>
          </Table>

          <h3 className="about_sub">XP, levels and stat points</h3>
          <p>
            Every monster you beat gives XP. You keep the XP of a trip when you come home. At home your XP turns into levels. A new level fills your HP and gives you {RULES.POINTS_PER_LEVEL}{' '}
            stat points.
          </p>
          <p>
            Open the hero sheet with <kbd>I</kbd> to spend a point. One point gives +5 max HP, or +1 Attack, or +1 Defense, or +1 Speed.
          </p>
          <Table label="XP for each level">
            <thead>
              <tr>
                <th scope="col">Your level</th>
                {Array.from({ length: 10 }, (_, level) => (
                  <th key={level} scope="col" className="num">
                    {level}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">XP to the next level</th>
                {Array.from({ length: 10 }, (_, level) => (
                  <td key={level} className="num">
                    {xp_needed(level)}
                  </td>
                ))}
              </tr>
            </tbody>
          </Table>

          <h3 className="about_sub">Choose your hero</h3>
          <p>
            There are {AVATAR_OPTIONS.length} heroes. They all start with the same numbers. They look different and they have two skills of their own: the first from the start, the second from level{' '}
            {RULES.SECOND_SKILL_LEVEL}. Press <kbd>O</kbd> and open the Hero tab to choose. Only an account keeps your choice.
          </p>
          <Table label="Heroes and their skills">
            <thead>
              <tr>
                <th scope="col">Hero</th>
                <th scope="col">First skill (V)</th>
                <th scope="col">Second skill (Z)</th>
                <th scope="col">Helper role</th>
              </tr>
            </thead>
            <tbody>
              {AVATAR_OPTIONS.map((hero) => {
                const [first, second] = get_hero_skills(hero.id)
                return (
                  <tr key={hero.id}>
                    <th scope="row">
                      <span className="about_who">
                        <span
                          className="board_avatar_crest board_avatar_sprite"
                          style={{ backgroundColor: hero.bg, borderColor: hero.border, backgroundImage: `url(${hero.sprite_src})` }}
                          aria-hidden="true"
                        />
                        {hero.label}
                      </span>
                    </th>
                    <td>
                      <strong>{first.name}</strong>: {first.text}
                    </td>
                    <td>
                      <strong>{second.name}</strong>: {second.text}
                    </td>
                    <td>{HELPER_ROLE_OF[hero.id] ?? '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </Band>

        <SkillsSection>
          <ul className="about_list">
            <li>You earn these skills for ever. Dying does not take them away.</li>
            <li>
              Tough Skin takes 2 more off every hit, on top of your Defense. A hit still does at least a quarter of the monster&apos;s Attack.
            </li>
            <li>
              Power Strike hits all monsters close around you. After each use it waits {sec(RULES.POWER_MS)} seconds. The Power Ring cuts that wait in half. A Blue Potion makes it ready at once.
            </li>
            <li>Kills of your helpers do not count for Power Strike.</li>
            <li>To run away, take the south door or read a Scroll while a monster is after you.</li>
          </ul>
        </SkillsSection>

        <Band id="floors" title="The 10 floors">
          <p>
            Monsters crack out of the walls and the floor. Beat enough of them and the stairs in the north open. The door in the south always takes you home.
          </p>
          <Table label="Monsters on each floor">
            <thead>
              <tr>
                <th scope="col">Floor</th>
                <th scope="col">Monster</th>
                <th scope="col" className="num">
                  HP
                </th>
                <th scope="col" className="num">
                  Attack
                </th>
                <th scope="col" className="num">
                  Speed
                </th>
                <th scope="col" className="num">
                  XP
                </th>
                <th scope="col" className="num">
                  Stone gold
                </th>
                <th scope="col" className="num">
                  Kills for the stairs
                </th>
                <th scope="col" className="num">
                  Level
                </th>
              </tr>
            </thead>
            {CAVE_FLOORS.map((entry) => (
              <tbody key={entry.floor}>
                {entry.floor === 7 ? (
                  <tr>
                    <th scope="row">{SAFE_FLOOR.floor}</th>
                    <td colSpan={6}>Safe floor. No monsters. Rest at the camp fire.</td>
                    <td className="num">0</td>
                    <td className="num">{SAFE_FLOOR.level_hint}+</td>
                  </tr>
                ) : null}
                <tr>
                  <th scope="rowgroup" rowSpan={entry.other ? 2 : 1}>
                    {entry.floor}
                    {entry.floor === 5 ? ' mini boss' : entry.floor === 10 ? ' boss' : ''}
                  </th>
                  {monster_cells(entry.monster)}
                  <td className="num" rowSpan={entry.other ? 2 : 1}>
                    {entry.kills_to_open}
                  </td>
                  <td className="num" rowSpan={entry.other ? 2 : 1}>
                    {entry.level_hint}+
                  </td>
                </tr>
                {entry.other ? <tr>{monster_cells(entry.other)}</tr> : null}
              </tbody>
            ))}
          </Table>
          <p>
            Stone gold is what the magic stone of that monster sells for. Kills are for playing alone. Level is only a hint, nothing is locked.
          </p>

          <h3 className="about_sub">How a floor goes</h3>
          <ul className="about_list">
            <li>Every trip starts on floor 1. Stairs on floors you cleared before are open when you arrive.</li>
            <li>
              On floors 1 to 4 and 7 to 9, 2 of every 3 monsters are the first one in the table, and 1 of every 3 is the second one.
            </li>
            <li>
              A crack in the wall or the floor shows where a monster will come out. Then it chases you. It winds up for {sec(RULES.WINDUP_MS)} seconds before it hits. Step back or jump and the hit misses.
            </li>
            <li>After a hit nothing can hurt you for {sec(RULES.SAFE_MS)} seconds.</li>
            <li>
              Every monster drops a magic stone. Walk over it to take it. 1 in {RULES.CRYSTAL_ODDS} drops a Purple Crystal too. 1 in {RULES.FANG_ODDS} monsters, but never a boss, also drops a rare fang. A fang sells for {RULES.FANG_WORTH} times the stone.
            </li>
            <li>
              1 floor in {RULES.CHEST_ODDS} has a chest. You open it with a Golden Key. It has {RULES.CHEST_GOLD} gold and {RULES.CHEST_FLOOR_GOLD} more for each floor. 1 chest in {RULES.CHEST_GEAR_ODDS} can also have a piece of gear that is better than yours.
            </li>
          </ul>

          <h3 className="about_sub">Monster rush</h3>
          <ul className="about_list">
            <li>
              On normal floors from floor {RULES.RUSH_FIRST_FLOOR} on, 1 floor in {RULES.RUSH_ODDS} has a monster rush. At most one can happen on a trip, and never on floor 1, 5, 6 or 10.
            </li>
            <li>
              It starts after half the kills on the floor. A horn sounds, the room shakes for {sec(RULES.RUSH_WARN_MS)} seconds, and then for {sec(RULES.RUSH_ACTIVE_MS)} seconds a new monster comes every {sec(RULES.RUSH_SPAWN_MS)} seconds, up to {RULES.RUSH_MOST} at once. They have {RULES.RUSH_HP_PCT}% of their normal HP and give full XP.
            </li>
            <li>
              Survive to the end and every magic stone from the rush is worth double, plus one Purple Crystal for sure. The south door stays open the whole time, and leaving counts as running away.
            </li>
          </ul>

          <h3 className="about_sub">Mini boss, safe floor and boss</h3>
          <ul className="about_list">
            <li>
              Floor 5 has a mini boss, the Horn Brute. Floor 10 has the boss, the Deep Wraith. There is only one monster on these floors. It is slow to kill and hits hard. Beat it and the stairs open.
            </li>
            <li>
              A boss rests only {sec(RULES.BOSS_REST_MS)} seconds between swings, a normal monster {sec(RULES.REST_MS)}. A swing also hits every fighter next to the boss, even when its target jumped.
            </li>
            <li>
              Monsters that see a Shield helper go for him first. A boss that has just hit a Shield goes for somebody else with its next swing.
            </li>
            <li>Floor 6 is safe. There are no monsters. Walk close to the camp fire to heal. Coming in counts as clearing the floor.</li>
            <li>When you beat the boss you see the victory window once. Then take the south door to keep the XP of your trip.</li>
          </ul>
        </Band>

        <Band id="death" title="Death and going home" alt>
          <p>You can go home any time. You can also fall in a fight.</p>
          <div className="about_cols">
            <div>
              <h3 className="about_sub">You go home alive</h3>
              <p>Walk through the south door, or read a Scroll. You keep everything this trip gave you: XP, magic stones and fangs.</p>
              <p>
                Your hired helpers take {RULES.HELPER_SHARE}% of the trip&apos;s XP each. Then they leave.
              </p>
            </div>
            <div>
              <h3 className="about_sub">You fall</h3>
              <p>When your HP is 0, you wake up in town with full HP.</p>
              <p>You lose the XP, the magic stones and the fangs of this trip. Your hired helpers leave, and the gold you paid for them is gone.</p>
            </div>
          </div>
          <h3 className="about_sub">What you always keep</h3>
          <p>
            Your level and stat points, your gold, your gear and items, your skills, your titles and best times, and the XP you took home before. In town the camp fire heals you.
          </p>
        </Band>

        <Band id="guild" title="The Guild">
          <p>
            The Guild is at the east side of town. Walk up the steps and through the door. Mumble the mole stands behind the desk.
          </p>
          <ul className="about_list">
            <li>
              <strong>Reception.</strong> Press <kbd>X</kbd> to sell all your magic stones at once. Fangs sell one by one, so you can keep one for the Fang Blade.
            </li>
            <li>
              <strong>Shop corner.</strong> Press <kbd>X</kbd> to see the list of gear and items below. Gear is worn at once. Only the best piece of each kind counts, so you cannot buy a weaker one.
            </li>
            <li>
              <strong>The rug.</strong> Three helpers wait here for hire. More about them after the list.
            </li>
            <li>Nobody fights in the Guild. You can have at most {RULES.MOST_GOLD.toLocaleString('en-US')} gold.</li>
          </ul>
          <p>
            Both kinds of potion share one wait of {sec(RULES.POTION_WAIT_MS)} seconds. After you drink, you cannot drink another for that time.
          </p>
        </Band>

        <GearSection is_full />

        <Band id="helpers" title="Helpers for hire">
          <p>
            A helper walks behind you and fights beside you. You pay at once and he works for one hunt. You can hire at most {RULES.MOST_HELPERS}. They make fights easier, but they never win alone.
          </p>
          <ul className="about_list">
            <li>Walk to a helper on the rug and press X. You see his rank, his role and his price. Press the button to hire him.</li>
            <li>Changed your mind, and still in town? Send him away and you get your gold back. After you go through the gate, the gold is gone.</li>
            <li>
              When you go home or fall, your helpers leave. Each takes {RULES.HELPER_SHARE}% of the XP of that trip when you go home alive.
            </li>
            <li>
              They only fight for {sec(RULES.LEAD_MS)} seconds after you hit a monster, and only monsters within {RULES.LEAD_REACH} pixels of you. Stop fighting and they stop too.
            </li>
            <li>A helper who falls lies there until the next floor, then he gets up with half his HP.</li>
            <li>
              After you win {RULES.NEW_OFFERS_AFTER} more fights, 3 new helpers can wait on the rug. There is always a Shield or a Healer among them.
            </li>
            <li>
              Helpers make a floor harder. Alone, each one adds {RULES.HELPER_KILLS_PCT}% more kills for the stairs and lets 1 more monster come at the same time.
            </li>
          </ul>

          <h3 className="about_sub">Ranks</h3>
          <p>
            The better the rank, the better the helper and the higher the price. A helper works at the level of his rank, but never more than {RULES.HELPER_AHEAD} levels above your hero.
            Rank C and better can also use a second skill.
          </p>
          <Table label="Helper ranks">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col" className="num">
                  Chance
                </th>
                <th scope="col" className="num">
                  Level
                </th>
                <th scope="col" className="num">
                  Gold
                </th>
                <th scope="col">Second skill</th>
              </tr>
            </thead>
            <tbody>
              {HELPER_RANKS.map((rank) => (
                <tr key={rank.name}>
                  <th scope="row">{rank.name}</th>
                  <td className="num">{rank.chance}%</td>
                  <td className="num">{rank.level}</td>
                  <td className="num">{rank.price}</td>
                  <td>{rank.has_second ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </Table>

          <h3 className="about_sub">Roles</h3>
          <p>
            HP and Attack are a share of a hero of the same level. Only some heroes are for hire. They are the ones with a role in the table of heroes.
          </p>
          <Table label="Helper roles">
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col">What he does</th>
                <th scope="col" className="num">
                  HP
                </th>
                <th scope="col" className="num">
                  Attack
                </th>
                <th scope="col" className="num">
                  Defense
                </th>
              </tr>
            </thead>
            <tbody>
              {HELPER_ROLES.map((role) => (
                <tr key={role.name}>
                  <th scope="row">{role.name}</th>
                  <td>
                    {role.words}.{' '}
                    {role.name === 'Shield'
                      ? `Monsters within ${RULES.SHIELD_REACH} pixels go for him first.`
                      : role.name === 'Scout'
                        ? 'Walks 1.2 times as fast when he is not beside you. Picks up stones near you.'
                        : role.name === 'Healer'
                          ? `Heals the weakest fighter under ${RULES.HEAL_BELOW}% HP by ${RULES.HEAL_PART}% of that fighter's max HP, every ${sec(RULES.HEALER_WAIT_MS)} seconds.`
                          : 'Shoots small bolts, and steps back when a monster comes close.'}
                  </td>
                  <td className="num">{role.hp}%</td>
                  <td className="num">{role.attack}%</td>
                  <td className="num">{role.defense > 0 ? `+${role.defense}` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Band>

        <Band id="friends" title="Playing with friends" alt>
          <p>
            2 or 3 friends can go down together. Everybody needs an account. There are at most {RULES.MAX_PARTY_FIGHTERS} fighters, helpers included.
          </p>
          <p>
            <strong>Rooms are not open everywhere yet.</strong> If the game does not ask you at the dungeon gate, you play alone for now.
          </p>

          <h3 className="about_sub">Start a room</h3>
          <ol className="about_list">
            <li>Walk to the dungeon gate. The game asks: Alone or With friends. Choose With friends.</li>
            <li>
              Make a new room. It has a code of {CODE_LENGTH} signs. Or type the code of a friend. A link like <code>/game/?room=AB3CD</code> works too.
            </li>
            <li>Choose a hero for this room. It does not change the hero of your account.</li>
            <li>
              Press Ready. You need at least {MIN_PLAYERS} players. When all are ready, a countdown of 3 seconds starts. Then you go down together.
            </li>
          </ol>
          <p>
            Nobody is the boss of the room. Nobody can throw out another player. Whoever has the code can come in. In the room, every player can put helpers from their own Guild offers on an empty place. They pay for it when the countdown ends. If a friend comes and the room is full, the helper hired last leaves and the gold comes back. A helper follows the player who paid, and leaves when that player goes home or falls.
          </p>

          <h3 className="about_sub">In the dungeon</h3>
          <ul className="about_list">
            <li>The server runs the dungeon. Your browser only sends your keys. So everybody sees the same monsters.</li>
            <li>Every fighter who stands gets the full XP of every kill. Power Strike counts only for the player who made the last hit.</li>
            <li>When one of you picks up a stone, a crystal or a fang, everybody who stands gets one. The gold of a chest is shared the same way. The gear of a chest goes to the player who used the key.</li>
            <li>
              The stairs open when the floor is cleared, or at once when even the weakest friend has cleared that floor before. Everybody who stands must be within {RULES.STAIRS_GROUP_REACH} pixels, or {sec(RULES.STAIRS_WAIT_MS)} seconds pass after the first one walks in. Nobody goes down while a friend lies on the floor.
            </li>
            <li>The south door and the Scroll are for you alone. You keep your trip and the others go on.</li>
            <li>There is no pause. Rest on floor 6.</li>
          </ul>

          <h3 className="about_sub">A fallen friend</h3>
          <p>
            At 0 HP you lie there for {sec(RULES.REVIVE_FALL_MS[0])} seconds. On your second fall in a trip it is {sec(RULES.REVIVE_FALL_MS[1])} seconds, then {sec(RULES.REVIVE_FALL_MS[2])} seconds. Monsters ignore you.
          </p>
          <ul className="about_list">
            <li>
              A friend who stands within {RULES.REVIVE_REACH} pixels of you for {sec(RULES.REVIVE_HOLD_MS)} seconds helps you up. You get up with {RULES.REVIVE_HP_PCT}% HP and {sec(RULES.REVIVE_GUARD_MS)} seconds of guard.
            </li>
            <li>If the friend walks away, the {sec(RULES.REVIVE_HOLD_MS)} seconds start again. Helpers cannot help you up.</li>
            <li>When the time is over, it is the normal death. You wake up in town and lose the trip. You can watch from the room until the others are back.</li>
            <li>If all fighters are down, everybody dies at once.</li>
          </ul>

          <h3 className="about_sub">Lost connection</h3>
          <p>
            If the server hears nothing from you for {sec(LOST_AFTER_MS)} seconds, the computer plays your hero. He stays near a friend and hits back. He drinks no potions and uses no Scroll and no skill. Come back within {sec(LOST_HOME_MS)} seconds, also after you reload the page, and you have your hero again. After that time he goes home with what he has. He can fall like anybody, so pulling the plug is no way out. If nobody is connected any more, everybody goes home after that time and the room closes.
          </p>

          <h3 className="about_sub">Harder monsters</h3>
          <p>
            More fighters, harder monsters. The table shows the numbers compared to playing alone. Bosses stay one monster, but they get more HP.
          </p>
          <Table label="Monsters for friends">
            <thead>
              <tr>
                <th scope="col">Players</th>
                <th scope="col" className="num">
                  Monster HP
                </th>
                <th scope="col" className="num">
                  Kills for the stairs
                </th>
                <th scope="col" className="num">
                  Boss HP
                </th>
                <th scope="col" className="num">
                  Monsters at the same time
                </th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2].map((i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  <td className="num">{RULES.PARTY_HP_PCT[i]}%</td>
                  <td className="num">{RULES.PARTY_KILLS_PCT[i]}%</td>
                  <td className="num">{RULES.PARTY_BOSS_HP_PCT[i]}%</td>
                  <td className="num">{i === 0 ? 'the same' : `+${RULES.PARTY_EXTRA_MOST * i}, and packs +${RULES.PARTY_EXTRA_PACK * i}`}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p>
            In a room, each helper also gives monsters {RULES.PARTY_HELPER_HP_PCT}% more HP, but not the boss. Playing alone, a helper does not change their HP.
          </p>
        </Band>

        <Band id="titles" title="Titles and best times">
          <p>
            A title is a name you earn for a deed. It has no strength. Pick the one you like in the hero sheet (<kbd>I</kbd>). It shows next to your name on the Guild board.
          </p>
          <p>
            <strong>Titles and best times only count when you play alone, with no helper.</strong> A trip with a friend or a hired helper does not count for them.
          </p>
          <Table label="Titles">
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">How to earn it</th>
              </tr>
            </thead>
            <tbody>
              {TITLE_RULES.map((title) => (
                <tr key={title.name}>
                  <th scope="row">{title.name}</th>
                  <td>{title.rule}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <h3 className="about_sub">Best times</h3>
          <p>
            The game keeps your fastest time for each floor, except floor 6. The clock starts with your first move on the floor and stops when the floor is cleared. A time under {RULES.MIN_RECORD_TENTHS / 10} seconds does not count. Your best time for floor 10 shows on the Guild board.
          </p>
          <p>If you reload the page in the middle of a trip, the clocks of that trip stop, and so do the titles that need a whole trip.</p>
        </Band>

        <Band id="saving" title="Saving" alt>
          <ul className="about_list">
            <li>The game saves by itself. You do not press anything.</li>
            <li>
              <strong>As a guest</strong> your hero is saved in this browser, on this computer. If you clear the browser data, the hero is gone.
            </li>
            <li>
              <strong>With an account</strong> your hero is saved on our server too. You can play on other computers. You can also change your hero, join a room with friends and be on the Guild board. <Link to="/login">Sign in</Link> or <Link to="/login" search={{ mode: 'signup' }}>create an account</Link>.
            </li>
            <li>If you sign in and have a guest hero and an account hero, the game asks which one you want to keep.</li>
            <li>In a room with friends the server saves your hero on each new floor and at the end of the trip.</li>
            <li>
              <Link to="/privacy">What we store</Link>
            </li>
          </ul>
        </Band>

        <PlayCtaSection />
      </main>
      <SiteFooter />
    </>
  )
}
