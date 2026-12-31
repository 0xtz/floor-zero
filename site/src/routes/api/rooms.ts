import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../lib/auth'
import { make_ticket } from '../../rooms/ticket'

// where the party rooms are, and a ticket for who is logged in. game/web/src/party/connection.ts asks this before each connection.
// on Vercel they are on the server at ROOMS_URL. server.ts has them itself and sets both variables.
// has_rooms is only false when a variable is missing: then playing alone still works
export const Route = createFileRoute('/api/rooms')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.ROOMS_SECRET ?? ''
        const url = process.env.ROOMS_URL ?? ''
        const has_rooms = url !== '' && secret !== ''
        if (!has_rooms && process.env.NODE_ENV === 'production') {
          console.error('/api/rooms', 'no party rooms: ROOMS_URL and ROOMS_SECRET must both be set (docs/online.md)')
        }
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
          { has_rooms, url: url || null, ticket },
          { headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
