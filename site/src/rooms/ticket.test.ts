// tests: the ticket that proves who opens a party socket
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { describe, test } from 'node:test'
import { make_ticket, read_ticket, TICKET_MS } from './ticket'

const SECRET = 'a'.repeat(64)
const NOW = 1_800_000_000_000

describe('the ticket for the party server', () => {
  const good = make_ticket('user_a', SECRET, NOW)
  const [id, until, signature] = good.split('.') as [string, string, string]

  test('a good one says who it is, also with signs that mean something in an address', () => {
    assert.equal(read_ticket(good, SECRET, NOW), 'user_a')
    assert.equal(read_ticket(good, SECRET, NOW + TICKET_MS - 1), 'user_a')
    assert.equal(read_ticket(make_ticket('é.&=/ b', SECRET, NOW), SECRET, NOW), 'é.&=/ b')
  })

  test('an old one is refused, also with a new time written into it', () => {
    assert.equal(read_ticket(good, SECRET, NOW + TICKET_MS), null)
    assert.equal(read_ticket(`${id}.${Number(until) + TICKET_MS}.${signature}`, SECRET, NOW + TICKET_MS), null)
  })

  test('the signature of one user is no good for another', () => {
    const other = Buffer.from('user_b').toString('base64url')
    assert.equal(read_ticket(`${other}.${until}.${signature}`, SECRET, NOW), null)
  })

  test('a forged one is refused', () => {
    assert.equal(read_ticket(make_ticket('user_a', 'b'.repeat(64), NOW), SECRET, NOW), null)
    // signed with the right secret, but not as a ticket
    const plain = crypto.createHmac('sha256', SECRET).update(`${id}.${until}`).digest('base64url')
    assert.equal(read_ticket(`${id}.${until}.${plain}`, SECRET, NOW), null)
    for (const bad of ['', '.', '..', 'user_a', `${id}.${until}`, `${id}.${until}.`, `${id}.${until}.AAAA`, `${good}.x`, `${id}..${signature}`]) {
      assert.equal(read_ticket(bad, SECRET, NOW), null, bad)
    }
  })

  test('without a secret nothing is signed and nothing is read', () => {
    assert.throws(() => make_ticket('user_a', ''))
    assert.equal(read_ticket(good, '', NOW), null)
  })
})
