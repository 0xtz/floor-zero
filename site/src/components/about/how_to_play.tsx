// the About page: what the game is, and the keys
import { Band, Keys, Table, sec } from './parts'
import * as RULES from '../../shared/blood_numbers'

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

export function IdeaBand() {
  return (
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
  )
}

export function KeysBand() {
  return (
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
  )
}
