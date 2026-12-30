# 010 - Backup and undo

## Goal
I know how to get data back and how to go back to the last version, because I did both once.

## Rules
- Neon Free can only go back 6 hours. So every night at 03:00 UTC a GitHub Action runs `pg_dump`, encrypts the file and
  keeps it for 30 days. Emails are in it, so it is never stored open
- The Action uses its own read-only database user. The password for the files is a GitHub secret, and I keep a copy
  outside of GitHub
- A failed backup must fail loudly: an empty or tiny file is an error, and GitHub sends an email
- `docs/online.md` gets three short lists:
  - **Update:** all checks, `./run.sh build`, look at the save length, add to the database first, merge, play one minute
  - **Undo the program:** Railway, last good version, Rollback. It is kept for 72 hours. After that: `git revert` and merge
  - **Undo the data:** one hero from `hero_save_history`, or everything from a nightly file into a NEW Neon branch, look at
    it, and only then switch `DATABASE_URL`
- Database changes only add, so the version before always still runs

## Files
`.github/workflows/backup.yml`, `docs/online.md`

## Risks
- `pg_dump` must be at least as new as the Postgres at Neon
- GitHub may start a planned Action late, and pauses it in repos that are quiet for long: look at the date once a month
- Losing the password loses the backups

## Done when
- One nightly file was brought back into an empty database, and the number of heroes and one hero's words are the same
- A test version with a wrong word on the home page went live and was undone in under 5 minutes
- One hero was set back by an hour from the history
- The Action fails when the database address is wrong
