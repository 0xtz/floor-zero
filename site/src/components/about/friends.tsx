// the About page: playing with friends
import { CODE_LENGTH, LOST_AFTER_MS, LOST_HOME_MS, MIN_PLAYERS } from '../../shared/party_protocol'
import { Band, Table, sec } from './parts'
import * as RULES from '../../shared/blood_numbers'

export function FriendsBand() {
  return (
    <Band id="friends" title="Playing with friends" alt>
      <p>
        2 or 3 friends can go down together. Everybody needs an account. There are at most {RULES.MAX_PARTY_FIGHTERS} fighters, helpers included.
      </p>
      <p>
        <strong>Rooms are not open everywhere yet.</strong> If the game does not ask you at the dungeon gate, you play alone for now.
      </p>

      <h3 className="about_sub">Start a room</h3>
      <ol className="about_list">
        <li>Walk to the dungeon gate and press X. Choose With friends.</li>
        <li>
          Make a new room. It has a code of {CODE_LENGTH} signs. Or type the code of a friend. A link like <code>/game/?room=AB3CD</code> works too.
        </li>
        <li>The window closes and you stand in town with your friends. Walk around, heal at the fire, or visit the Guild. A friend inside the Guild is not drawn in town, and the bar says "in the Guild".</li>
        <li>
          Walk to the dungeon gate and press X to get ready. Press X again, or walk away, to take it back. You need at least {MIN_PLAYERS} players. When all are ready, a countdown of 3 seconds starts. Then you go down together.
        </li>
        <li>After the trip everyone is back in town in the same room and can go again. If you die or leave early, you stand in town and can watch the others from the bar.</li>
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
  )
}
