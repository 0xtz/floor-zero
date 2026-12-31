import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { auth_client } from '../lib/auth-client'
import { get_avatar_option } from '../lib/avatars'
import { format_tenths } from '../lib/titles'

interface BoardEntry {
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
  title?: string | null
  best_floor10_tenths?: number | null
}

interface HeroStats {
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  xp: number
  skills: string[]
}

interface StatsResponse {
  signed_in: boolean
  stats: HeroStats | null
  board: BoardEntry[]
}

const BOARD_COLUMNS = ['Hero', 'Level', 'Floors Cleared', 'Best F10', 'Gold', 'Skills'] as const

export function AccountSection() {
  const { data: session } = auth_client.useSession()
  const [board, set_board] = useState<BoardEntry[]>([])
  const [my_stats, set_my_stats] = useState<HeroStats | null>(null)
  const [is_loading, set_is_loading] = useState(true)
  const [load_error, set_load_error] = useState<string | null>(null)

  const fetch_stats = useCallback(async () => {
    set_is_loading(true)
    set_load_error(null)
    try {
      const response = await fetch('/api/stats', { credentials: 'include' })
      if (!response.ok) {
        throw new Error(`status ${response.status}`)
      }
      const data = (await response.json()) as StatsResponse
      set_board(data.board)
      set_my_stats(data.stats)
    } catch (error) {
      console.error('account_section:fetch_stats', error)
      set_load_error('Could not load Guild board right now.')
    } finally {
      set_is_loading(false)
    }
  }, [])

  useEffect(() => {
    void fetch_stats()
  }, [fetch_stats, session?.user?.id])

  const handle_sign_out = useCallback(async () => {
    await auth_client.signOut()
  }, [])

  return (
    <section id="account" className="band band_account" aria-labelledby="account_title">
      <div className="section_inner">
        <div className="account_layout">
          {/* cloud save overview and auth links */}
          <div className="account_copy">
            <h2 id="account_title" className="section_heading">
              Cloud save &amp; Guild board
            </h2>
            <p className="section_intro">
              {session?.user
                ? `Signed in as ${session.user.name}. Your deepest floor, level, gold, and skills are tied to this account.`
                : 'Sign in with a Guild account to keep your level, gold, gear, and unlocked skills across browsers and appear on the board.'}
            </p>

            <ul className="account_perks">
              <li className="account_perk">
                <span className="perk_mark" aria-hidden="true" />
                <span>Sync level, gold, gear, and skills between browsers.</span>
              </li>
              <li className="account_perk">
                <span className="perk_mark" aria-hidden="true" />
                <span>Post your deepest dungeon floor to the Guild board.</span>
              </li>
              <li className="account_perk">
                <span className="perk_mark" aria-hidden="true" />
                <span>Guest play stays available without signing in.</span>
              </li>
            </ul>

            {session?.user ? (
              <div className="account_actions">
                <a className="btn_primary_sm" href="/game/index.html">
                  Play as {session.user.name}
                </a>
                <Link className="btn_secondary_sm" to="/settings">
                  Change hero
                </Link>
                <button
                  type="button"
                  className="btn_secondary_sm"
                  onClick={handle_sign_out}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="account_actions">
                <Link className="btn_primary_sm" to="/login">
                  Sign in
                </Link>
                <Link
                  className="btn_secondary_sm"
                  to="/login"
                  search={{ mode: 'signup' }}
                >
                  Create account
                </Link>
              </div>
            )}
          </div>

          {/* live guild board from remote postgres */}
          <div className="board_panel">
            <div className="board_header">
              <h3 className="board_title">Guild Board</h3>
              <span className="board_status">
                {session?.user && my_stats
                  ? `Lv ${my_stats.level} · F${my_stats.deepest_floor}`
                  : 'Live'}
              </span>
            </div>

            <div className="board_table_wrap">
              <table className="board_table">
                <thead>
                  <tr>
                    {BOARD_COLUMNS.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {is_loading ? (
                    <tr>
                      <td className="board_empty" colSpan={BOARD_COLUMNS.length}>
                        <p className="board_empty_text">Loading Guild board...</p>
                      </td>
                    </tr>
                  ) : load_error ? (
                    <tr>
                      <td className="board_empty" colSpan={BOARD_COLUMNS.length}>
                        <p className="board_empty_title">Board unavailable</p>
                        <p className="board_empty_text">{load_error}</p>
                      </td>
                    </tr>
                  ) : board.length === 0 ? (
                    <tr>
                      <td className="board_empty" colSpan={BOARD_COLUMNS.length}>
                        <p className="board_empty_title">No runs recorded yet</p>
                        <p className="board_empty_text">
                          Sign in and clear a floor to be the first hero on the Guild board.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    board.map((entry) => {
                      const avatar = get_avatar_option(entry.avatar_id)
                      return (
                        <tr key={`${entry.hero_name}-${entry.deepest_floor}-${entry.gold}`}>
                          <td>
                            <span className="board_hero_cell">
                              {avatar.sprite_src ? (
                                <span
                                  className="board_avatar_crest board_avatar_sprite"
                                  style={{
                                    backgroundColor: avatar.bg,
                                    borderColor: avatar.border,
                                    backgroundImage: `url(${avatar.sprite_src})`,
                                  }}
                                  aria-hidden="true"
                                />
                              ) : (
                                <span
                                  className="board_avatar_crest"
                                  style={{
                                    backgroundColor: avatar.bg,
                                    borderColor: avatar.border,
                                    color: avatar.accent,
                                  }}
                                  aria-hidden="true"
                                >
                                  {avatar.glyph}
                                </span>
                              )}
                              <span className="board_hero_name_wrap">
                                <span>{entry.hero_name}</span>
                                {entry.title ? (
                                  <span className="board_hero_title">{entry.title}</span>
                                ) : null}
                              </span>
                            </span>
                          </td>
                          <td>{entry.level}</td>
                          <td>{entry.deepest_floor}</td>
                          <td>{format_tenths(entry.best_floor10_tenths)}</td>
                          <td>{entry.gold}</td>
                          <td>{entry.skills.length > 0 ? entry.skills.join(', ') : '—'}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
