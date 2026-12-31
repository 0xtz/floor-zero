// what the map may ask and tell the game, see MapGame in map/types.ts. in a party the friends' server answers
import { IS_TOUCH } from '../../../../site/src/shared/blood_numbers.ts'
import { ROOM_CAP, SAVE_CAP } from '../../../../site/src/shared/game_exports.ts'
import type { CloudSync } from '../account.ts'
import type { MapGame } from '../map/types.ts'
import type { create_party } from '../party/create_party.ts'
import type { OpenGame } from './open_game.ts'
import { LOOK_IDS } from './settings_window.ts'

// 25 + 8 monsters * 7 + 60 stones * 3 + 4 fighters * 13 props * 5 + 3 helpers * 8 = 545
const TICK_CAP = 1024
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })

interface MapGameOptions {
  cloud: CloudSync
  party: ReturnType<typeof create_party>
  in_party: () => boolean
  save: () => void
  sync: () => void
}
export function create_map_game({ e, handle, save_ptr, guard, alloc }: OpenGame, { cloud, party, in_party, save, sync }: MapGameOptions) {
  let tick_ptr = 0

  // image names: hero, town background, this floor's monster, the one from the floor above, this floor's map
  function read_art() {
    const n = e.read_surface_art(handle, save_ptr, SAVE_CAP * 4) >>> 0
    return decoder.decode(new Uint8Array(e.memory.buffer, save_ptr, n)).split(' ')
  }
  const map_game: MapGame = {
    room() {
      const ptr = guard(() => alloc(ROOM_CAP))
      const n = guard(() => e.read_surface_room(handle, ptr, ROOM_CAP)) >>> 0
      if (n === 0) console.error(`room: the floor does not fit into ${ROOM_CAP} bytes`)
      const rows = decoder.decode(new Uint8Array(e.memory.buffer, ptr, n)).split('\n')
      e.blood_free(ptr, ROOM_CAP)
      return { cols: rows[0].length, tiles: rows.join('') }
    },
    hero: () => party.watch_hero() ?? cloud.getAvatarId(),
    look: i => LOOK_IDS[i],
    look_name(i) {
      const n = e.read_surface_look_name(i, save_ptr, SAVE_CAP * 4) >>> 0
      return decoder.decode(new Uint8Array(e.memory.buffer, save_ptr, n))
    },
    monsters: () => read_art().slice(2, 4),
    map: () => read_art()[4],
    friend_names: () => party.friend_names(),
    is_party: () => party.is_playing(),
    party_overlays: () => party.overlays(),
    at_gate: () => party.is_asking(),
    prompt_text: () => party.prompt_text(),
    tick(dx, dy, actions, ms) {
      if (party.is_playing()) {
        const state = party.tick(dx, dy, actions, ms)
        if (state) return state
      }
      tick_ptr ||= guard(() => alloc(TICK_CAP * 4))
      ;[dx, dy] = party.at_gate(dx, dy, ms)
      const wait = cloud.isWaiting() || cloud.isInParty() || party.is_open() || in_party()
      const n = guard(() => e.read_surface_tick(
        handle,
        wait ? 0 : dx,
        wait ? 0 : dy,
        // a touch screen stays one, or its town buttons go away
        wait ? actions & IS_TOUCH : actions,
        wait ? 0 : ms,
        tick_ptr,
        TICK_CAP,
      )) >>> 0
      const state = [...new Float32Array(e.memory.buffer, tick_ptr, n)]
      // dying: save now, not at the next step, so a reload does not dodge it
      if (!wait && state[13] > 0) save()
      party.see(state)
      return party.append_town_friends(state)
    },
    // a tap in the Guild, in pixels of its picture
    walk_to(x, y) {
      if (cloud.isWaiting() || party.is_open()) return
      guard(() => e.read_surface_walk_to(handle, x, y))
    },
    sync,
  }

  return {
    map_game,
    read_art,
    free() { if (tick_ptr) e.blood_free(tick_ptr, TICK_CAP * 4) },
  }
}
