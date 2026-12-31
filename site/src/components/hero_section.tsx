import { Fragment, useCallback, useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { CONTROL_HINTS, HERO_SHEET } from '../data/game_data'
import { auth_client } from '../lib/auth-client'
import { SpriteSheet } from './sprite_sheet'

export function HeroSection() {
  const play_link_ref = useRef<HTMLAnchorElement>(null)
  const { data: session } = auth_client.useSession()

  const handle_sign_out = useCallback(async () => {
    await auth_client.signOut()
  }, [])

  // focus Play on initial load so pressing Enter starts the game immediately
  useEffect(() => {
    play_link_ref.current?.focus({ preventScroll: true })
  }, [])

  return (
    <section className="hero_screen" aria-labelledby="hero_title">
      <div className="hero_backdrop" aria-hidden="true">
        <img
          className="hero_map"
          src="/game/art/maps/deep_caves.webp"
          alt=""
          width={2016}
          height={1344}
          decoding="async"
          fetchPriority="high"
        />
        <div className="hero_shade" />
      </div>

      <nav className="hero_topbar" aria-label="Main">
        <a className="topbar_brand" href="#loop">
          Floor Zero
        </a>

        <div className="topbar_links">
          <a className="topbar_anchor" href="#loop">
            Loop
          </a>
          <a className="topbar_anchor" href="#caves">
            Caves
          </a>
          <a className="topbar_anchor" href="#gear">
            Gear
          </a>
          <Link className="topbar_anchor" to="/about">
            About
          </Link>
          {session?.user ? (
            <button
              type="button"
              className="topbar_signin"
              onClick={handle_sign_out}
            >
              {session.user.name} · Sign out
            </button>
          ) : (
            <Link className="topbar_signin" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </nav>

      <div className="title_stack">
        <SpriteSheet
          sheet={HERO_SHEET}
          alt=""
          is_lazy={false}
          is_hero_shadow
          class_name="hero_walker"
        />

        <h1 id="hero_title" className="game_title">
          Floor Zero
        </h1>

        <div className="title_rule" aria-hidden="true">
          <span className="rule_rivet" />
          <span className="rule_bar" />
          <span className="rule_bar" />
          <span className="rule_rivet" />
        </div>

        <p className="game_tagline">
          Fight monsters, grab magic stones, sell at the Guild, buy gear, and go deeper.
        </p>

        <a
          ref={play_link_ref}
          className="play_button"
          href="/game/index.html"
          autoFocus
        >
          <span className="play_arrow" aria-hidden="true" />
          Play
        </a>

        <p className="controls_line">
          {CONTROL_HINTS.map((hint) => (
            <span key={hint.action} className="controls_group">
              {hint.keys.map((key_label, index) => (
                <Fragment key={key_label}>
                  {index > 0 && hint.connector ? <span>{hint.connector}</span> : null}
                  <kbd>{key_label}</kbd>
                </Fragment>
              ))}
              <span>{hint.action}</span>
            </span>
          ))}
        </p>
      </div>

      <a className="scroll_hint" href="#loop">
        <span>Inside the dungeon</span>
        <span className="scroll_chevron" aria-hidden="true" />
      </a>
    </section>
  )
}
