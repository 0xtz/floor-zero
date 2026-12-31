// the About page: the Guild, and helpers for hire
import { HELPER_RANKS, HELPER_ROLES } from '../../data/game_data'
import { Band, Table, sec } from './parts'
import * as RULES from '../../shared/blood_numbers'

export function GuildBand() {
  return (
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
  )
}

export function HelpersBand() {
  return (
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
  )
}
