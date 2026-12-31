// The note a browser takes from the site to the party server: "this is user X", signed with ROOMS_SECRET.
// /api/rooms writes it, server.ts reads it. They can run on two computers, so no login cookie has to cross.
import crypto from 'node:crypto'

export const TICKET_MS = 60_000

function sign(body: string, secret: string): Buffer {
  return crypto.createHmac('sha256', secret).update(`party:${body}`).digest()
}

export function make_ticket(user_id: string, secret: string, now = Date.now()): string {
  if (!secret) {
    throw new Error('ROOMS_SECRET is not set')
  }
  const body = `${Buffer.from(user_id).toString('base64url')}.${now + TICKET_MS}`
  return `${body}.${sign(body, secret).toString('base64url')}`
}

// the user id, or null for anything that is not a fresh ticket of ours
export function read_ticket(ticket: string, secret: string, now = Date.now()): string | null {
  const [id, until, signature, ...rest] = ticket.split('.')
  if (!secret || !id || !until || !signature || rest.length > 0) {
    return null
  }
  const wanted = sign(`${id}.${until}`, secret)
  const given = Buffer.from(signature, 'base64url')
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    return null
  }
  return Number(until) > now ? Buffer.from(id, 'base64url').toString() : null
}
