// the About page: titles, best times, and saving
import { Link } from '@tanstack/react-router'
import { TITLE_RULES } from '../../data/game_data'
import { Band, Table } from './parts'
import * as RULES from '../../shared/blood_numbers'

export function TitlesBand() {
  return (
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
  )
}

export function SavingBand() {
  return (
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
  )
}
