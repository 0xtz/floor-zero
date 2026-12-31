import { Link } from '@tanstack/react-router'

export function SiteFooter() {
  return (
    <footer className="site_footer">
      <div className="section_inner footer_inner">
        <div className="footer_brand">
          <p className="footer_title">Floor Zero</p>
          <p className="footer_note">
            Play as guest in your browser, or sign in to save stats to the Guild board.
          </p>
        </div>

        <p className="footer_controls">
          Arrows or WASD walk, X hit, C Power Strike, Space jump.
        </p>

        <p className="footer_tech">
          <Link to="/about">About the game</Link> · Made with Blood and TanStack Start.{' '}
          <Link to="/privacy">What we store</Link>
        </p>
      </div>
    </footer>
  )
}
