import { defineConfig, loadEnv } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'

export default defineConfig(({ mode }) => {
  // populate server process.env from site/.env without exposing secrets to client code
  const loaded = loadEnv(mode, process.cwd(), '')
  for (const [key, value] of Object.entries(loaded)) {
    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }

  const ngrok_hosts = ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.io', '.ngrok.app']

  return {
    server: {
      port: 8080,
      strictPort: true,
      allowedHosts: ngrok_hosts,
    },
    preview: {
      port: 8080,
      strictPort: true,
      allowedHosts: ngrok_hosts,
    },
    plugins: [
      {
        // the game is a finished page in public/, shown at /game. server.ts and the Vercel route below do the same
        name: 'game-page',
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            req.url = req.url?.replace(/^\/game\/?(?=\?|$)/, '/game/index.html')
            next()
          })
        },
      },
      tanstackStart(),
      // only for Vercel (docs/online.md). everywhere else server.ts runs the site, so nitro must not take it along (serverEntry). fra1 is next to the database
      process.env.VERCEL ? nitro({ preset: 'vercel', serverEntry: false, vercel: { functions: { regions: ['fra1'] }, config: { version: 3, routes: [{ src: '^/game/?$', dest: '/game/index.html' }] } } }) : null,
      viteReact(),
    ],
  }
})
