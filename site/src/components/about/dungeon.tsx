// the About page: the floors with their monsters, and going home
import { SpriteSheet } from '../sprite_sheet'
import { CAVE_FLOORS, MONSTERS, SAFE_FLOOR, type MonsterArtName } from '../../data/game_data'
import { Band, Table, sec } from './parts'
import * as RULES from '../../shared/blood_numbers'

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

export function FloorsBand() {
  return (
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

      <h3 className="about_sub">Monsters with a move of their own</h3>
      <ul className="about_list">
        <li>
          <strong>Bog Frog.</strong> Walk out of the way of its slow spit, or jump over it. Up close it bites instead.
        </li>
        <li>
          <strong>Crystal Beetle.</strong> Its front is armour, so hits from the front do much less damage. Hit it from behind or from the sides. It turns slowly, so come round to its back.
        </li>
        <li>
          <strong>Echo Bat.</strong> It swoops through the place where you stand. Step aside or jump, then hit it while it rests after the swoop.
        </li>
        <li>
          <strong>Stone Golem.</strong> When it lifts, walk out of the ring around it, or jump. Nothing hits you in the air.
        </li>
        <li>
          <strong>Crimson Ant.</strong> They come in a pack, call each other and come from different sides. Fight with a wall at your back, so fewer sides are open.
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
  )
}

export function DeathBand() {
  return (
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
  )
}
