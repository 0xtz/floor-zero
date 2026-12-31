import { type FormEvent, useEffect, useState } from 'react'
import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { SpriteSheet } from '../components/sprite_sheet'
import { auth_client } from '../lib/auth-client'
import { auth_only_middleware, fetch_is_authenticated } from '../lib/auth-middleware'
import { AVATAR_OPTIONS, get_avatar_option, get_hero_skills } from '../lib/avatars'

export const Route = createFileRoute('/settings')({
  server: {
    middleware: [auth_only_middleware],
  },
  beforeLoad: async () => {
    if (!(await fetch_is_authenticated())) {
      throw redirect({ to: '/login' })
    }
  },
  head: () => ({
    meta: [{ title: 'Settings · Floor Zero' }],
  }),
  component: SettingsPage,
})

interface HeroStats {
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
}

interface SoundSettings {
  sound: number
  music: number
  is_muted: boolean
}

type LoadState = 'loading' | 'ready' | 'failed'

// same key, shape and defaults as game/web/src/audio.ts, so the game picks these up when it opens
const SOUND_STORE_KEY = 'floor_zero_sound'
const DEFAULT_SOUND: SoundSettings = { sound: 0.6, music: 0.4, is_muted: false }
const VOLUME_ROWS = [
  { key: 'sound', label: 'Sounds' },
  { key: 'music', label: 'Music' },
] as const

function read_sound_settings(): SoundSettings {
  const settings = { ...DEFAULT_SOUND }
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_STORE_KEY) ?? 'null')
    for (const key of ['sound', 'music'] as const) {
      if (saved?.[key] >= 0 && saved[key] <= 1) settings[key] = saved[key]
    }
    settings.is_muted = saved?.is_muted === true
  } catch (error) {
    console.error('settings:sound_load', error)
  }
  return settings
}

async function save_avatar(avatar_id: string) {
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
  const [stats, set_stats] = useState<HeroStats | null>(null)
  const [load_state, set_load_state] = useState<LoadState>('loading')
  const [saved_avatar_id, set_saved_avatar_id] = useState('explorer')
  const [avatar_id, set_avatar_id] = useState('explorer') // picked, shown before it is saved
  const [avatar_status, set_avatar_status] = useState('')
  const [is_saving, set_is_saving] = useState(false)
  const [name, set_name] = useState('')
  const [name_status, set_name_status] = useState('')
  const [sound, set_sound] = useState(DEFAULT_SOUND)
  const [sign_out_error, set_sign_out_error] = useState('')

  useEffect(() => set_sound(read_sound_settings()), [])
  useEffect(() => set_name(user_name), [user_name])

  // the hero can only be changed once the saved one is known
  useEffect(() => {
    if (!user_id) return
    let active = true
    fetch('/api/stats', { credentials: 'include' })
      .then((response) => {
        if (!response.ok) throw new Error(`status ${response.status}`)
        return response.json() as Promise<{ stats: HeroStats | null }>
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

  // 3. handlers
  const handle_save_avatar = async () => {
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
  }

  const handle_save_name = async (event: FormEvent<HTMLFormElement>) => {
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
  }

  const handle_sound = (change: Partial<SoundSettings>) => {
    const next = { ...sound, ...change }
    set_sound(next)
    try {
      localStorage.setItem(SOUND_STORE_KEY, JSON.stringify(next))
    } catch (error) {
      console.error('settings:sound_save', error)
    }
  }

  const handle_sign_out = async () => {
    set_sign_out_error('')
    try {
      const result = await auth_client.signOut()
      if (result.error) throw new Error(result.error.message ?? 'sign out failed')
      await navigate({ to: '/' })
    } catch (error) {
      console.error('settings:sign_out', error)
      set_sign_out_error('Could not sign out. Try again.')
    }
  }

  // 4. derived values
  const hero = get_avatar_option(avatar_id)
  const is_hero_changed = avatar_id !== saved_avatar_id
  const is_locked = is_saving || load_state !== 'ready'
  const shown_stats = [
    { label: 'Level', value: stats?.level ?? 0 },
    { label: 'Floors cleared', value: stats?.deepest_floor ?? 0 },
    { label: 'Gold', value: stats?.gold ?? 0 },
  ]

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
          <a className="btn_primary_sm" href="/game/index.html">
            Play
          </a>
        </header>

        <div className="settings_layout">
          {/* the hero as shown in the game and on the Guild board */}
          <section className="settings_hero" aria-label="Your hero">
            <div
              className="settings_stage"
              style={{ backgroundColor: hero.bg, borderColor: hero.border }}
            >
              {load_state === 'ready' ? (
                <SpriteSheet
                  sheet={{
                    src: hero.sprite_src,
                    cols: 4,
                    rows: 3,
                    width: 256,
                    height: 192,
                    feet_ratio: 0.94,
                  }}
                  alt={hero.label}
                  is_lazy={false}
                  is_hero_shadow
                  class_name="settings_sprite"
                />
              ) : null}
            </div>
            <p className="settings_hero_name">{user_name || 'Your hero'}</p>
            {load_state === 'failed' ? (
              <p className="auth_error" role="alert">
                Could not load your hero. Reload the page to try again.
              </p>
            ) : load_state === 'loading' ? (
              <p className="auth_hint">Loading your hero...</p>
            ) : (
              <>
                <div className="settings_about">
                  <h2>{hero.label}</h2>
                  <p>{hero.description}</p>
                  {get_hero_skills(hero.id).map((skill) => (
                    <p key={skill.name}>
                      <strong>{skill.name}</strong> ({skill.key}): {skill.text}
                    </p>
                  ))}
                </div>
                <dl className="settings_stats">
                  {shown_stats.map((stat) => (
                    <div key={stat.label}>
                      <dt>{stat.label}</dt>
                      <dd>{stat.value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="auth_hint">
                  {stats?.skills.length
                    ? `Skills earned: ${stats.skills.join(', ')}`
                    : 'No skills earned yet. They unlock from how you play.'}
                </p>
              </>
            )}
          </section>

          <div className="settings_groups">
            <section className="settings_group" aria-labelledby="settings_look">
              <div className="settings_group_head">
                <h2 id="settings_look">Hero</h2>
                <span className="settings_status" role="status">
                  {avatar_status}
                </span>
              </div>
              <div className="avatar_grid" role="group" aria-labelledby="settings_look">
                {AVATAR_OPTIONS.map((option) => {
                  const is_active = load_state === 'ready' && avatar_id === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={is_active ? 'avatar_tile is_active' : 'avatar_tile'}
                      aria-pressed={is_active}
                      disabled={is_locked}
                      onClick={() => {
                        set_avatar_id(option.id)
                        set_avatar_status('')
                      }}
                    >
                      <span
                        className="avatar_sprite"
                        style={{
                          backgroundColor: option.bg,
                          backgroundImage: `url(${option.sprite_src})`,
                        }}
                        aria-hidden="true"
                      />
                      <span className="avatar_tile_name">{option.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className="settings_save_row">
                <span className="auth_hint">
                  {is_hero_changed ? `${hero.label} is not saved yet.` : ''}
                </span>
                <button
                  type="button"
                  className="btn_secondary_sm"
                  disabled={is_locked || !is_hero_changed}
                  onClick={handle_save_avatar}
                >
                  Save hero
                </button>
              </div>
            </section>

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

            <section className="settings_group" aria-labelledby="settings_sound">
              <div className="settings_group_head">
                <h2 id="settings_sound">Sound</h2>
                <label className="settings_mute">
                  <input
                    type="checkbox"
                    checked={sound.is_muted}
                    onChange={(event) => handle_sound({ is_muted: event.target.checked })}
                  />
                  Mute all
                </label>
              </div>
              {VOLUME_ROWS.map(({ key, label }) => (
                <label key={key} className="settings_volume">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sound[key]}
                    onChange={(event) =>
                      handle_sound({ [key]: event.target.valueAsNumber, is_muted: false })
                    }
                  />
                  <span className="settings_volume_value">
                    {sound.is_muted ? 'Off' : `${Math.round(sound[key] * 100)}%`}
                  </span>
                </label>
              ))}
              <p className="auth_hint">
                Kept in this browser. If the game is already open, reload it to hear the change.
              </p>
            </section>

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
