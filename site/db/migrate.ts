// brings the database up to db/schema.sql: bun run --cwd site db:migrate
// only adds, and is safe to run twice. it takes DATABASE_URL, which bun also reads from site/.env. backup first (docs/online.md)
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const ONLY_ADDS = /^(CREATE (TABLE|(UNIQUE )?INDEX) IF NOT EXISTS \w+|ALTER TABLE \w+ ADD COLUMN IF NOT EXISTS \w+)\b[^;]*$/

const statements = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  .replace(/--.*$/gm, '')
  .split(';')
  .map((text) => text.trim())
  .filter(Boolean)
const refused = statements.find((text) => !ONLY_ADDS.test(text) || (text.startsWith('ALTER') && /,|\bDROP\b/i.test(text)))
if (refused) throw new Error(`schema.sql may only add, this does more: ${refused}`)

const connection_string = process.env.DATABASE_URL?.trim()
if (!connection_string) throw new Error('DATABASE_URL is not set')
const { host, pathname } = new URL(connection_string)
console.log(`database ${pathname.slice(1)} on ${host}`)

const client = new Client({ connectionString: connection_string, connectionTimeoutMillis: 10_000 })
// postgres says "already exists, skipping" as a notice
let is_there = false
client.on('notice', ({ code }) => { is_there ||= code === '42P07' || code === '42701' })
await client.connect()
try {
  // all of it or nothing
  await client.query('BEGIN')
  // never wait long: everybody who plays would wait behind this
  await client.query(`SET LOCAL lock_timeout = '5s'`)
  const done: string[] = []
  for (const statement of statements) {
    is_there = false
    await client.query(statement)
    done.push(`${is_there ? 'already there' : 'added'}: ${statement.match(ONLY_ADDS)![1]!.replace(' IF NOT EXISTS', '')}`)
  }
  await client.query('COMMIT')
  console.log(done.join('\n'))
} finally {
  await client.end()
}
