# 009 - Go online

## Goal
The game runs on a real address, and an account made there works.

**Waits:** the user wants Railway and the domain later (2026-12-30).

## You do (accounts and money)
1. Railway: make an account, choose Hobby ($5 a month), set the hard spending limit to $10
2. Neon: nothing new to buy. The database we have holds heroes to keep, so it becomes the live one
3. The domain, if there is one. Until then the free `*.up.railway.app` address works

## Rules
- **Git:** private GitHub repo `floor-zero`. Private because the big source pictures and old work are in the history.
  About 280 MB, and no file is near GitHub's 100 MB limit. Check before the first push: no `.env` in the whole history
- **Releases:** Railway builds the `Dockerfile` from `main`. Work happens on branches, a merge is a release
- **Region:** Amsterdam. One copy of the server, never more: step 018 keeps rooms in its memory
- **Secrets:** `DATABASE_URL`, `BETTER_AUTH_SECRET` (new, 32 random bytes) and `BETTER_AUTH_URL` only in Railway's
  variables. Nothing from the local `.env` is used again
- **Login:** in `auth.ts` trust the ngrok addresses only when the server runs locally. Today any ngrok page is trusted.
  Cookies only over https. Login tries are limited per visitor, so set which header carries the visitor's address
  (Railway sits in front of us) and check it
- **Database:** the one we have becomes the live one, with its accounts and heroes. First a full copy with `pg_dump`, then only add
  what is new in `site/db/schema.sql`. Tests move to a new, empty Neon project, and the local `.env` points there from then on.
  The live database gets a new password, because the old one was used for tests
- Health check on `/health`, set in Railway's page. Its config file format is being retired, so do not add one
- One short page "What we store": email, name, hero
- The sign-up page says that a forgotten password cannot be reset yet

## Files
`site/src/lib/auth.ts`, `site/src/lib/env.ts`, `site/src/routes/login.tsx`, a small `privacy.tsx`, `docs/online.md` (new: how everything is set up, without secrets)

## Risks
- `BETTER_AUTH_URL` must be exactly the real address, or login fails. It changes again when the domain comes
- Neon Free sleeps after 5 minutes: the first login may be a bit slower
- Neon Free stops after 100 compute hours or 5 GB of traffic in a month. The browser save still works then. The paid
  plan has no fixed fee

## Done when
- Every account and hero from before is still there: same number of rows, and one old hero logs in and plays
- On my phone, over mobile data: sign up, play, close, log in on the computer, and the same hero is there
- 10 wrong passwords in a row are stopped, and another visitor can still log in
- The game still works as a guest while the database is switched off
- `git log --all -- '*.env'` is empty

## Found on 2026-12-30
- `site/db/schema.sql` is looser than the live database. Live `hero_stats` also has: `user_id` references `"user"(id)`
  with `ON DELETE CASCADE`, and `level`, `deepest_floor`, `gold`, `xp` must be 0 or more. Put these in the file before
  the new test database is made from it (better-auth tables first)
- `hero_save_history` has no such link, so its rows stay when an account is deleted. The site has no delete button yet

## Progress log
- 2026-12-30: the user chose Vercel for now, for one player. Live, see `docs/online.md`. Railway comes back with the party
- Done: new secret, ngrok only trusted locally, https cookies, login limit in the database (new table `rateLimit`),
  `/privacy`, the note about passwords, a full backup, the live rules of `hero_stats` in `schema.sql`
- Checked on the real address with a test account, deleted after: sign up, save, the same hero at phone size,
  wrong passwords stopped after 3 also with faked addresses, a foreign page gets 403. 2 accounts and 2 heroes as before
- Open: a real phone. An old hero logs in. Tests still use the live database: a second, empty Neon project is missing.
  The database password was used for tests and is not changed yet. The game while the database is down was not tried online
- 2026-12-31: the user wants everything to stay on Vercel and only the party server on Railway, see `031-rooms-on-railway.md`
