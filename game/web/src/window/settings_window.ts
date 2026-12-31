// the settings window is drawn by blood, the volumes live in audio.ts and the hero in the account. this carries them back and forth
import { AVATAR_OPTIONS } from '../../../../site/src/shared/avatars.ts'
import { LOOK_FAILED, LOOK_IDLE, LOOK_SAVED, LOOK_SAVING } from '../../../../site/src/shared/blood_numbers.ts'
import { SAVE_CAP } from '../../../../site/src/shared/game_exports.ts'
import { toggle_fullscreen } from '../account.ts'
import { change_settings, get_settings, play, watch_settings } from '../audio.ts'
import type { Profile } from '../save/types.ts'
import { get_zoom, set_zoom } from '../zoom.ts'
import type { OpenGame } from './open_game.ts'

export const LOOK_IDS = AVATAR_OPTIONS.map(({ id }) => id)
const percent = (volume: number) => Math.round(volume * 100)

interface SettingsOptions {
  sign_out: () => unknown
  // true once the account has him
  save_avatar: (id: string) => Promise<boolean>
  // draws again
  redraw: () => void
}
export function open_settings({ e, handle, save_ptr, guard, is_dead }: OpenGame, { sign_out, save_avatar, redraw }: SettingsOptions) {
  let look_id: string = LOOK_IDS[0]
  let look_state: number = LOOK_IDLE
  let has_account = false
  let account_name = 'Guest'
  let account_status = ''
  // what the settings window can ask for, by its ASK_ number
  const ASKS: ((() => unknown) | null)[] = [null, sign_out, () => location.assign('/login'), toggle_fullscreen, () => location.assign('/'), () => location.assign('/settings')]

  // same order as read_settings in hero/settings.blood
  function show() {
    if (is_dead()) return
    const { sound, music, is_muted } = get_settings()
    const words = [LOOK_IDS.indexOf(look_id), look_state, has_account ? 1 : 0, percent(sound), percent(music), is_muted ? 1 : 0, get_zoom()]
    new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
    if (!guard(() => e.read_surface_settings_load(handle, save_ptr, words.length))) console.error('settings: refused', words)
    const { written } = new TextEncoder().encodeInto(`${account_status}\n${account_name}`, new Uint8Array(e.memory.buffer, save_ptr, SAVE_CAP * 4))
    if (!guard(() => e.read_surface_account(handle, save_ptr, written))) console.error('settings: refused account text')
    redraw()
  }
  async function save_look(id: string) {
    look_state = LOOK_SAVING
    look_state = await save_avatar(id) ? LOOK_SAVED : LOOK_FAILED
    show()
  }
  watch_settings(show)

  return {
    show,
    show_profile({ signed_in, user_name, avatar_id }: Profile) {
      account_name = user_name
      has_account = signed_in
      look_id = avatar_id
      show()
    },
    show_status(text: string) {
      account_status = text
      show()
    },
    // what the player changed in the window since the last step
    read() {
      if (!(e.read_surface_settings(handle, save_ptr, SAVE_CAP) >>> 0)) return
      const [wanted, sound, music, muted, asked, zoom] = new Uint32Array(e.memory.buffer, save_ptr, 6)
      const now = get_settings()
      const is_sound_new = sound !== percent(now.sound)
      if (is_sound_new || music !== percent(now.music) || !!muted !== now.is_muted) {
        change_settings({ sound: sound / 100, music: music / 100, is_muted: !!muted })
        if (is_sound_new) play('hit')
      }
      set_zoom(zoom)
      if (wanted && look_state !== LOOK_SAVING) void save_look(LOOK_IDS[wanted - 1])
      if (asked) void ASKS[asked]!()
    },
  }
}
