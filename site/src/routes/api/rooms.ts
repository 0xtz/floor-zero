import { createFileRoute } from '@tanstack/react-router'

// party rooms need a server that stays on, so only server.ts has them. game/web/src/party.ts asks this
export const Route = createFileRoute('/api/rooms')({
  server: {
    handlers: {
      GET: () => Response.json({ has_rooms: process.env.HAS_ROOMS === '1' }),
    },
  },
})
