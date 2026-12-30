import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../../lib/auth'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => get_auth().handler(request),
      POST: ({ request }) => get_auth().handler(request),
    },
  },
})
