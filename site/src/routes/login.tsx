import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { auth_client } from '../lib/auth-client'

type AuthMode = 'signin' | 'signup'

interface LoginSearch {
  mode?: AuthMode
}

interface FieldErrors {
  name?: string
  email?: string
  password?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate_login_search(search: Record<string, unknown>): LoginSearch {
  if (search.mode === 'signup') {
    return { mode: 'signup' }
  }
  return {}
}

export const Route = createFileRoute('/login')({
  validateSearch: validate_login_search,
  head: () => ({
    meta: [{ title: 'Sign in · Floor Zero' }],
  }),
  component: LoginPage,
})

function LoginPage() {
  // 1. router hooks
  const search = Route.useSearch()
  const navigate = useNavigate()

  // 2. session state
  const { data: session, isPending: is_session_loading } = auth_client.useSession()

  // 3. local state
  const [mode, set_mode] = useState<AuthMode>(search.mode === 'signup' ? 'signup' : 'signin')
  const [name, set_name] = useState('')
  const [email, set_email] = useState('')
  const [password, set_password] = useState('')
  const [is_password_visible, set_is_password_visible] = useState(false)
  const [is_submitting, set_is_submitting] = useState(false)
  const [errors, set_errors] = useState<FieldErrors>({})
  const [form_error, set_form_error] = useState<string | null>(null)

  const is_signup = mode === 'signup'

  // sync mode when navigating between /login and /login?mode=signup
  useEffect(() => {
    set_mode(search.mode === 'signup' ? 'signup' : 'signin')
    set_errors({})
    set_form_error(null)
  }, [search.mode])

  // 4. handlers
  const handle_mode_change = useCallback((next_mode: AuthMode) => {
    set_mode(next_mode)
    set_errors({})
    set_form_error(null)
  }, [])

  const handle_toggle_password = useCallback(() => {
    set_is_password_visible((current) => !current)
  }, [])

  const handle_sign_out = useCallback(async () => {
    await auth_client.signOut()
  }, [])

  const handle_submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()

      const next_errors: FieldErrors = {}
      const trimmed_name = name.trim()
      const trimmed_email = email.trim()

      if (is_signup && trimmed_name.length < 2) {
        next_errors.name = 'Enter a hero name with at least 2 letters.'
      }

      if (!trimmed_email) {
        next_errors.email = 'Enter your email address.'
      } else if (!EMAIL_PATTERN.test(trimmed_email)) {
        next_errors.email = 'Enter a valid email address.'
      }

      if (password.length < 8) {
        next_errors.password = 'Password must be at least 8 characters.'
      }

      if (Object.keys(next_errors).length > 0) {
        set_errors(next_errors)
        set_form_error(null)
        return
      }

      set_errors({})
      set_form_error(null)
      set_is_submitting(true)

      try {
        const result = is_signup
          ? await auth_client.signUp.email({
              name: trimmed_name,
              email: trimmed_email,
              password,
            })
          : await auth_client.signIn.email({
              email: trimmed_email,
              password,
            })

        if (result.error) {
          set_form_error(result.error.message ?? 'Could not sign in. Please check your details.')
          return
        }

        await navigate({ to: '/' })
      } catch (error) {
        console.error('login:submit', error)
        set_form_error('Could not reach the server. Please try again.')
      } finally {
        set_is_submitting(false)
      }
    },
    [email, is_signup, name, navigate, password],
  )

  if (!is_session_loading && session?.user) {
    return (
      <main className="auth_screen">
        <div className="auth_panel">
          <div className="auth_top">
            <Link className="auth_back" to="/">
              &larr; Home
            </Link>
            <span className="auth_badge">Signed in</span>
          </div>

          <h1 className="auth_title">{session.user.name}</h1>
          <p className="auth_intro">
            Signed in as {session.user.email}. Your hero stats link to this account.
          </p>

          <div className="auth_form">
            <a className="auth_submit" href="/game/index.html" style={{ textAlign: 'center', textDecoration: 'none' }}>
              Play
            </a>
            <button type="button" className="auth_mode_btn" onClick={handle_sign_out}>
              Sign out
            </button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="auth_screen">
      <div className="auth_panel">
        {/* top navigation back to landing page */}
        <div className="auth_top">
          <Link className="auth_back" to="/">
            &larr; Home
          </Link>
          <span className="auth_badge">Guild account</span>
        </div>

        <h1 className="auth_title">
          {is_signup ? 'Create account' : 'Sign in'}
        </h1>
        <p className="auth_intro">
          {is_signup
            ? 'Create a Guild account to save your hero and climb the board across devices.'
            : 'Sign in to access your cloud hero save and Guild board ranking.'}
        </p>

        {/* compact mode switch (avoids full-width tabs) */}
        <div className="auth_mode_row" role="group" aria-label="Account mode">
          <button
            type="button"
            className={mode === 'signin' ? 'auth_mode_btn is_active' : 'auth_mode_btn'}
            aria-pressed={mode === 'signin'}
            onClick={() => handle_mode_change('signin')}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'auth_mode_btn is_active' : 'auth_mode_btn'}
            aria-pressed={mode === 'signup'}
            onClick={() => handle_mode_change('signup')}
          >
            Create account
          </button>
        </div>

        <form className="auth_form" onSubmit={handle_submit} noValidate>
          {is_signup ? (
            <div className="auth_field">
              <label className="auth_label" htmlFor="auth_name">
                Hero name
              </label>
              <input
                id="auth_name"
                name="name"
                type="text"
                className="auth_input"
                autoComplete="name"
                placeholder="Ash, Kael, Pip..."
                value={name}
                onChange={(event) => set_name(event.target.value)}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'auth_name_error' : undefined}
              />
              {errors.name ? (
                <p id="auth_name_error" className="auth_error" role="alert">
                  {errors.name}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="auth_field">
            <label className="auth_label" htmlFor="auth_email">
              Email
            </label>
            <input
              id="auth_email"
              name="email"
              type="email"
              className="auth_input"
              autoComplete="email"
              placeholder="hero@example.com"
              value={email}
              onChange={(event) => set_email(event.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'auth_email_error' : undefined}
            />
            {errors.email ? (
              <p id="auth_email_error" className="auth_error" role="alert">
                {errors.email}
              </p>
            ) : null}
          </div>

          <div className="auth_field">
            <div className="auth_label_row">
              <label className="auth_label" htmlFor="auth_password">
                Password
              </label>
              <button
                type="button"
                className="auth_reveal_btn"
                onClick={handle_toggle_password}
                aria-controls="auth_password"
                aria-pressed={is_password_visible}
              >
                {is_password_visible ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="auth_password"
              name="password"
              type={is_password_visible ? 'text' : 'password'}
              className="auth_input"
              autoComplete={is_signup ? 'new-password' : 'current-password'}
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => set_password(event.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'auth_password_error' : undefined}
            />
            {errors.password ? (
              <p id="auth_password_error" className="auth_error" role="alert">
                {errors.password}
              </p>
            ) : null}
          </div>

          {form_error ? (
            <div className="auth_notice" role="alert">
              <p className="auth_notice_title">Auth error</p>
              <p className="auth_notice_text">{form_error}</p>
            </div>
          ) : null}

          <button type="submit" className="auth_submit" disabled={is_submitting}>
            {is_submitting
              ? is_signup
                ? 'Creating...'
                : 'Signing in...'
              : is_signup
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>

        <div className="auth_footer">
          <p className="auth_switch">
            {is_signup ? 'Already have an account?' : 'New to Floor Zero?'}{' '}
            <button
              type="button"
              className="auth_switch_link"
              onClick={() => handle_mode_change(is_signup ? 'signin' : 'signup')}
            >
              {is_signup ? 'Sign in' : 'Create account'}
            </button>
          </p>
          <a className="auth_guest_link" href="/game/index.html">
            Play as guest
          </a>
        </div>
      </div>
    </main>
  )
}
