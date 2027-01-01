import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { HeroPicker } from '../components/settings/hero_picker'
import { HeroPreview } from '../components/settings/hero_preview'
import { SoundSection } from '../components/settings/sound_section'
import { auth_client } from '../lib/auth-client'
import { auth_only_middleware, fetch_is_authenticated } from '../lib/auth-middleware'
import type { HeroStatsRow } from '../lib/save-hero'
import { route_seo } from '../lib/seo'
import { get_avatar_option } from '../shared/avatars'
import { DEFAULT_SOUND, type SoundSettings, read_sound_settings, save_sound_settings } from '../shared/sound_settings'

export const Route = createFileRoute('/settings')({
  server: {
    middleware: [auth_only_middleware],
  },
  beforeLoad: async () => {
    if (!(await fetch_is_authenticated())) {
      throw redirect({ to: '/login' })
    }
  },
  head: () =>
    route_seo({
      title: 'Settings · Floor Zero',
      description: 'Manage your Floor Zero hero name, avatar, and sound settings.',
      path: '/settings',
      is_no_index: true,
    }),
  component: SettingsPage,
})

type LoadState = 'loading' | 'ready' | 'failed'

async function save_avatar(avatar_id: string): Promise<void> {
  const response = await fetch('/api/stats', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ avatar_id }),
  })
  if (!response.ok) throw new Error(`status ${response.status}`)
}

function SettingsPage() {
  // 1. router & session hooks
  const navigate = useNavigate()
  const { data: session } = auth_client.useSession()
  const user_id = session?.user?.id
  const user_name = session?.user?.name ?? ''

  // 2. local state
  const [stats, set_stats] = useState<HeroStatsRow | null>(null)
  const [load_state, set_load_state] = useState<LoadState>('loading')
  const [saved_avatar_id, set_saved_avatar_id] = useState('explorer')
  const [avatar_id, set_avatar_id] = useState('explorer') // picked, shown before it is saved
  const [avatar_status, set_avatar_status] = useState('')
  const [is_saving, set_is_saving] = useState(false)
  const [name, set_name] = useState('')
  const [name_status, set_name_status] = useState('')
  const [sound, set_sound] = useState(DEFAULT_SOUND)
  const [sign_out_error, set_sign_out_error] = useState('')

  // 3. effects
  useEffect(() => set_sound(read_sound_settings()), [])
  useEffect(() => set_name(user_name), [user_name])

  // the hero can only be changed once the saved one is known
  useEffect(() => {
    if (!user_id) return
    let active = true
    fetch('/api/stats', { credentials: 'include' })
      .then((response) => {
        if (!response.ok) throw new Error(`status ${response.status}`)
        return response.json() as Promise<{ stats: HeroStatsRow | null }>
      })
      .then((data) => {
        if (!active) return
        set_stats(data.stats)
        if (data.stats) {
          set_avatar_id(data.stats.avatar_id)
          set_saved_avatar_id(data.stats.avatar_id)
        }
        set_load_state('ready')
      })
      .catch((error) => {
        console.error('settings:load', error)
        if (active) set_load_state('failed')
      })
    return () => {
      active = false
    }
  }, [user_id])

  // 4. handlers
  const handle_pick_avatar = useCallback((id: string) => {
    set_avatar_id(id)
    set_avatar_status('')
  }, [])

  const handle_reset_avatar = useCallback(() => {
    set_avatar_id(saved_avatar_id)
    set_avatar_status('')
  }, [saved_avatar_id])

  const handle_save_avatar = useCallback(async () => {
    set_is_saving(true)
    set_avatar_status('Saving...')
    try {
      await save_avatar(avatar_id)
      set_saved_avatar_id(avatar_id)
      set_avatar_status('Saved')
    } catch (error) {
      console.error('settings:avatar', error)
      set_avatar_status('Could not save. Try again.')
    } finally {
      set_is_saving(false)
    }
  }, [avatar_id])

  const handle_save_name = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const next_name = name.trim()
      if (next_name.length < 2) {
        set_name_status('Use at least 2 letters.')
        return
      }
      set_is_saving(true)
      set_name_status('Saving...')
      try {
        const result = await auth_client.updateUser({ name: next_name })
        if (result.error) throw new Error(result.error.message ?? 'update failed')
        // saving the hero again copies the new name to the Guild board
        await save_avatar(saved_avatar_id)
        set_name(next_name)
        set_name_status('Saved')
      } catch (error) {
        console.error('settings:name', error)
        set_name_status('Could not save. Try again.')
      } finally {
        set_is_saving(false)
      }
    },
    [name, saved_avatar_id],
  )

  const handle_sound = useCallback((change: Partial<SoundSettings>) => {
    set_sound((prev) => {
      const next = { ...prev, ...change }
      save_sound_settings(next)
      return next
    })
  }, [])

  const handle_sign_out = useCallback(async () => {
    set_sign_out_error('')
    try {
      const result = await auth_client.signOut()
      if (result.error) throw new Error(result.error.message ?? 'sign out failed')
      await navigate({ to: '/' })
    } catch (error) {
      console.error('settings:sign_out', error)
      set_sign_out_error('Could not sign out. Try again.')
    }
  }, [navigate])

  // 5. derived values
  const hero = get_avatar_option(avatar_id)
  const is_locked = is_saving || load_state !== 'ready'

  return (
    <main className="settings_screen">
      <div className="settings_inner">
        <header className="settings_top">
          <div>
            <Link className="auth_back" to="/">
              &larr; Home
            </Link>
            <h1 className="settings_title">Settings</h1>
          </div>
          <a className="btn_primary_sm" href="/game">
            Play
          </a>
        </header>

        <div className="settings_layout">
          {/* animated hero preview, skills with ? toggletips, and stats */}
          <HeroPreview
            hero={hero}
            user_name={user_name}
            stats={stats}
            load_state={load_state}
          />

          <div className="settings_groups">
            <HeroPicker
              avatar_id={avatar_id}
              saved_avatar_id={saved_avatar_id}
              selected_hero={hero}
              avatar_status={avatar_status}
              is_ready={load_state === 'ready'}
              is_locked={is_locked}
              on_pick={handle_pick_avatar}
              on_save={handle_save_avatar}
              on_reset={handle_reset_avatar}
            />

            <section className="settings_group" aria-labelledby="settings_name">
              <div className="settings_group_head">
                <h2 id="settings_name">Name</h2>
                <span id="settings_name_status" className="settings_status" role="status">
                  {name_status}
                </span>
              </div>
              <form className="settings_name_form" onSubmit={handle_save_name}>
                <input
                  className="auth_input"
                  aria-labelledby="settings_name"
                  aria-describedby="settings_name_hint settings_name_status"
                  autoComplete="off"
                  maxLength={48}
                  value={name}
                  onChange={(event) => {
                    set_name(event.target.value)
                    set_name_status('')
                  }}
                />
                <button
                  type="submit"
                  className="btn_secondary_sm"
                  disabled={is_locked || name.trim() === user_name}
                >
                  Save
                </button>
              </form>
              <p id="settings_name_hint" className="auth_hint">
                Shown on the public Guild board.
              </p>
            </section>

            <SoundSection sound={sound} on_change={handle_sound} />

            <section className="settings_group" aria-labelledby="settings_account">
              <h2 id="settings_account">Account</h2>
              <div className="settings_account_row">
                <span className="settings_email">{session?.user?.email}</span>
                <button type="button" className="btn_secondary_sm" onClick={handle_sign_out}>
                  Sign out
                </button>
              </div>
              {sign_out_error ? (
                <p className="auth_error" role="alert">
                  {sign_out_error}
                </p>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
