import { Link, createFileRoute } from '@tanstack/react-router'
import { route_seo } from '../lib/seo'

export const Route = createFileRoute('/privacy')({
  head: () =>
    route_seo({
      title: 'What we store · Floor Zero',
      description: 'What Floor Zero stores when you play as a guest or sign in with an account.',
      path: '/privacy',
    }),
  component: PrivacyPage,
})

function PrivacyPage() {
  return (
    <main className="auth_screen">
      <div className="auth_panel">
        <div className="auth_top">
          <Link className="auth_back" to="/">
            Home
          </Link>
        </div>
        <h1 className="auth_title">What we store</h1>
        <p className="auth_intro">As a guest: nothing. Your hero stays in your browser.</p>
        <p className="auth_intro">
          With an account: your email, your hero name, your password in scrambled form, and your hero with up to 20
          older copies.
        </p>
        <p className="auth_intro">
          When you sign in we also keep your internet address and the name of your browser, to keep the login safe.
        </p>
        <p className="auth_intro">
          Everybody can see your hero name, picture, level, floor, gold and skills on the Guild board. Nobody can see
          your email.
        </p>
        <p className="auth_intro">
          There is no delete button yet. To have your account deleted, ask the person who gave you the link.
        </p>
      </div>
    </main>
  )
}
