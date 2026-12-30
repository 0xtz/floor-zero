import { type ReactNode } from 'react'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import home_css from '../styles/home.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      {
        name: 'description',
        content:
          'Floor Zero is a browser pixel-art dungeon RPG. Fight monsters, grab magic stones, sell them at the Guild, buy gear, and go deeper.',
      },
      { title: 'Floor Zero' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap',
      },
      // no digits on purpose: Silkscreen's 4 looks like a 9, so numbers fall back to JetBrains Mono
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&text=abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ%20%27%28%29%2B-%2C.%3A%3B%2F%C2%B7%25%26%21%3F&display=swap',
      },
      { rel: 'stylesheet', href: home_css },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundPage,
})

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function NotFoundPage() {
  return (
    <main className="not_found_screen">
      <div className="not_found_panel">
        <h1 className="not_found_title">Page not found</h1>
        <p className="not_found_text">
          That room is not in this dungeon. Head back to the entrance or start playing.
        </p>
        <div className="not_found_actions">
          <Link className="not_found_home" to="/">
            Home
          </Link>
          <a className="play_button" href="/game/index.html">
            <span className="play_arrow" aria-hidden="true" />
            Play
          </a>
        </div>
      </div>
    </main>
  )
}

function RootDocument({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
