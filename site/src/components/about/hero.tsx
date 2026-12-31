// the About page: the numbers of the hero, and how he grows
import { HELPER_ROLE_OF, HERO_START, xp_needed } from '../../data/game_data'
import { AVATAR_OPTIONS, get_hero_skills } from '../../shared/avatars'
import { Band, Table } from './parts'
import * as RULES from '../../shared/blood_numbers'

export function HeroBand() {
  return (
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
  )
}
