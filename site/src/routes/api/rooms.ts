import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../lib/auth'
import { make_ticket } from '../../rooms/ticket'

// are there party rooms, where, and a ticket for who is logged in. game/web/src/party.ts asks this before each connection.
// server.ts has the rooms itself (no url). on Vercel they are on the server at ROOMS_URL
export const Route = createFileRoute('/api/rooms')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.ROOMS_SECRET ?? ''
        const has_rooms = process.env.HAS_ROOMS === '1' && secret !== ''
        let ticket: string | null = null
        if (has_rooms) {
          try {
            const session = await get_auth().api.getSession({ headers: request.headers })
            if (session?.user?.id) ticket = make_ticket(session.user.id, secret)
          } catch (error) {
            console.error('/api/rooms GET', error)
          }
        }
        return Response.json(
          { has_rooms, url: process.env.ROOMS_URL || null, ticket },
          { headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
