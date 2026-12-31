// floor zero: the profile menu in the corner, and the hero's save in the account (/api/stats)
// keeps Blood WASM pure and validates loaded save words inside Blood read_save
import { toggle_settings, toggle_sheet } from './map/keys.ts'
import { create_sync_runner, type SyncRunnerOptions } from './save/sync_runner.ts'
import { hero_summary } from './save/hero_words.ts'
import type { HeroChoice, Profile, Words } from './save/types.ts'

// background and border behind each hero the player can choose, same as site/src/lib/avatars.ts
export const AVATARS = {
  explorer: ['#1f2e2e', '#c99658'],
  moss_scout: ['#1a2d26', '#3c8c5e'],
  ember_blade: ['#2c1d1c', '#b85c3a'],
  iron_delver: ['#1e252c', '#6d8394'],
  lantern_sage: ['#211c2c', '#7e63a3'],
  rose_blade: ['#3b2230', '#e89bb0'],
  dawn_patron: ['#1a2433', '#4f8fd8'],
  pack_scout: ['#23251e', '#8c6239'],
  spark_runner: ['#1a232b', '#4caeb6'],
  forge_smith: ['#26181a', '#d86838'],
  dusk_blade: ['#16262a', '#7b5ca8'],
  gold_fox: ['#2e181e', '#f0b858'],
  wind_rapier: ['#1b2533', '#8fa8c8'],
  gold_captain: ['#192438', '#4888c8'],
  green_archmage: ['#14261e', '#48a878'],
  axe_bulwark: ['#242126', '#9898a8'],
  twin_blades: ['#1e2434', '#3276b8'],
  giant_sword: ['#2b2118', '#d8a83c'],
} satisfies Record<string, [string, string]>

const by_id = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T // all of them are in index.html

let on_status_text: (text: string) => void = () => {} // the settings window shows it too

function show_status(text: string, is_error = false) {
  on_status_text(text)
  by_id('profile_status').textContent = text
  by_id('profile_status').classList.toggle('is_error', is_error)
}

function show_profile({ signed_in, user_name, avatar_id }: Profile) {
  const [background, border] = AVATARS[avatar_id as keyof typeof AVATARS]
  by_id('profile_avatar').style.backgroundColor = background
  by_id('profile_avatar').style.backgroundImage = `url('./art/heroes_map/${avatar_id}.webp')`
  by_id('profile_button').style.borderColor = signed_in ? border : ''
  by_id('profile_name').textContent = signed_in ? user_name : 'Guest'
  by_id('profile_sign_out').hidden = !signed_in
  by_id('profile_sign_in').hidden = signed_in
}

function format_summary(words: Words | null) {
  const { level, gold } = hero_summary(words)
  return `Lv ${level} · ${gold} gold`
}

function ask_hero_choice({ local_words, remote_words }: HeroChoice): Promise<'local' | 'cloud'> {
  const dialog = by_id<HTMLDialogElement>('sync_dialog')
  const local_btn = by_id('sync_keep_local')
  const cloud_btn = by_id('sync_keep_cloud')
  by_id('sync_local_stats').textContent = format_summary(local_words)
  by_id('sync_cloud_stats').textContent = format_summary(remote_words)

  // close the profile menu if open so the dialog sits cleanly on top
  try { by_id('profile_menu')?.hidePopover?.() } catch {}

  return new Promise(resolve => {
    const keep_open = (e: Event) => e.preventDefault()
    const choose = (picked: 'local' | 'cloud') => {
      dialog.removeEventListener('cancel', keep_open)
      local_btn.onclick = null
      cloud_btn.onclick = null
      if (dialog.open) dialog.close()
      resolve(picked)
    }
    dialog.addEventListener('cancel', keep_open)
    local_btn.onclick = () => choose('local')
    cloud_btn.onclick = () => choose('cloud')
    if (!dialog.open) dialog.showModal()
  })
}

export function toggle_fullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen()
  // Esc closes a window of the game first, holding it leaves full screen. only some browsers can do this
  return document.documentElement.requestFullscreen().then(() => (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape'])).catch(error => console.error('account:fullscreen', error))
}

export interface CloudSyncOptions {
  onStatus: (text: string) => void
  onRemoteSave: SyncRunnerOptions['on_remote_save']
  onFreshHero: () => unknown
  getLocalWords: () => Words | null
  onProfile: (profile: Profile) => void
}
export type CloudSync = ReturnType<typeof createCloudSync>
export function createCloudSync({ onStatus, onRemoteSave, onFreshHero, getLocalWords, onProfile }: CloudSyncOptions) {
  on_status_text = onStatus
  const runner = create_sync_runner({
    valid_avatars: AVATARS,
    get_local_words: getLocalWords,
    on_remote_save: onRemoteSave,
    on_fresh_hero: onFreshHero,
    ask_choice: ask_hero_choice,
    on_profile: profile => { show_profile(profile); onProfile(profile) },
    on_status: show_status,
  })

  // the hero is saved first: the next sign in loads him from the account
  async function sign_out() {
    await runner.flush()
    if (runner.has_pending()) return
    try {
      const response = await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
      if (!response.ok) throw new Error(`status ${response.status}`)
      location.reload()
    } catch (error) {
      console.error('account:sign_out', error)
      show_status('Could not log out. Try again', true)
    }
  }

  const handle_pagehide = () => runner.pagehide()
  const handle_online = () => runner.retry_now()
  window.addEventListener('pagehide', handle_pagehide)
  window.addEventListener('online', handle_online)

  by_id('profile_sheet').onclick = () => {
    by_id('profile_menu').hidePopover()
    toggle_sheet()
  }
  by_id('profile_settings').onclick = () => {
    by_id('profile_menu').hidePopover()
    toggle_settings()
  }
  by_id('profile_fullscreen').onclick = () => {
    by_id('profile_menu').hidePopover()
    void toggle_fullscreen()
  }
  by_id('profile_sign_out').onclick = sign_out

  show_profile({ signed_in: false, user_name: 'Guest', avatar_id: 'explorer' })
  show_status('Saved in this browser only')
  void runner.boot()

  return {
    signOut: sign_out,
    getAvatarId: () => runner.get_avatar_id(),
    saveAvatar: (id: string) => runner.save_avatar(id),
    getState: () => runner.get_state(),
    // true once the account has the newest save
    sendLastSave: async () => await runner.flush() && runner.get_state() === 'ready',
    pauseSaves: () => runner.pause_saves(),
    reloadFromAccount: () => runner.reload_from_account(),
    isWaiting: () => runner.is_waiting(),
    isInParty: () => runner.is_in_party(),
    onSave: (words: Words) => runner.on_save(words),
    close() {
      runner.close()
      window.removeEventListener('pagehide', handle_pagehide)
      window.removeEventListener('online', handle_online)
      const dialog = by_id<HTMLDialogElement>('sync_dialog')
      if (dialog?.open) dialog.close()
    },
  }
}
