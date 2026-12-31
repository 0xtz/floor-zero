// counts wrong room codes for each account, so nobody finds a room by guessing
export const MAX_WRONG_CODES = 10
export const WRONG_CODES_MS = 60_000

export class WrongCodes {
  // the times of the wrong codes, and until when the account has to wait
  private readonly accounts = new Map<string, { times: number[]; wait_until_ms: number }>()

  // null when the code is right, else how long this account must wait before the next try
  check(account_id: string, is_right: boolean, now: number): number | null {
    const wrong = this.accounts.get(account_id) ?? { times: [], wait_until_ms: 0 }
    if (now < wrong.wait_until_ms) {
      return wrong.wait_until_ms - now
    }
    if (is_right) {
      return null
    }
    wrong.times = [...wrong.times.filter((time) => now - time < WRONG_CODES_MS), now]
    if (wrong.times.length >= MAX_WRONG_CODES) {
      wrong.times = []
      wrong.wait_until_ms = now + WRONG_CODES_MS
    }
    this.accounts.set(account_id, wrong)
    return Math.max(0, wrong.wait_until_ms - now)
  }

  forget_old(now: number): void {
    for (const [account_id, { times, wait_until_ms }] of this.accounts) {
      if (now >= wait_until_ms && times.every((time) => now - time >= WRONG_CODES_MS)) this.accounts.delete(account_id)
    }
  }
}
