// saves the heroes of a party to the database, one write at a time for each, and tries again when it fails

// retry backoff for failed database writes
const RETRY_BASE_MS = 1000
const RETRY_MAX_MS = 10_000
// the server is stopping: tries this often, and is done before SHUTDOWN_TIMEOUT_MS of server.ts
const STOP_TRIES = 10
const STOP_RETRY_MS = 500
const STOP_MAX_MS = 7_500

export interface SavedPlayer {
  account_id: string
  is_done: boolean
  save_hero: (words: number[], is_final?: boolean) => Promise<void>
  unlock_account: () => void
  unlocked: boolean
  // latest save words queued for retry if a DB write fails
  pending_save: number[] | null
  // the write that is on its way
  saving: Promise<void> | null
  save_failures: number
  next_retry_ms: number
}

export class PartySaves<Player extends SavedPlayer> {
  private readonly now: () => number
  private readonly read_words: (player: Player) => number[] | null

  constructor(now: () => number, read_words: (player: Player) => number[] | null) {
    this.now = now
    this.read_words = read_words
  }

  queue(player: Player): void {
    const words = this.read_words(player)
    if (!words) {
      console.error('party:save', `could not read save words for ${player.account_id}`)
      this.unlock_if_done(player)
      return
    }
    player.pending_save = words
    player.next_retry_ms = 0
    if (!player.saving) {
      void this.flush(player)
    }
  }

  flush(player: Player): Promise<void> {
    if (player.saving) return player.saving
    const words = player.pending_save
    if (words === null) return Promise.resolve()
    player.pending_save = null
    player.saving = (async () => {
      let is_saved = false
      const is_final = player.is_done
      try {
        await player.save_hero(words, is_final)
        is_saved = true
        player.save_failures = 0
        player.next_retry_ms = 0
      } catch (error) {
        console.error('party:save', `failed to save ${player.account_id}, will retry`, error)
        // keep the newest save words so nothing is lost
        player.pending_save ??= words
        player.save_failures += 1
        player.next_retry_ms = this.now() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (player.save_failures - 1))
      }
      player.saving = null
      // newer words arrived while saving
      if (is_saved && player.pending_save !== null) await this.flush(player)
      else this.unlock_if_done(player)
    })()
    return player.saving
  }

  unlock_if_done(player: Player): void {
    if (!player.is_done || player.unlocked || player.pending_save !== null || player.saving) {
      return
    }
    player.unlocked = true
    player.unlock_account()
  }

  // tries every failed write that is due
  retry(players: readonly Player[], now_ms: number): void {
    for (const p of players) {
      if (p.pending_save !== null && !p.saving && now_ms >= p.next_retry_ms) void this.flush(p)
    }
  }

  // the server is stopping: waits for all writes, but not for ever
  async finish(players: readonly Player[]): Promise<void> {
    const deadline = performance.now() + STOP_MAX_MS
    const wait_until = (promise: Promise<void>) => {
      const left = deadline - performance.now()
      if (left <= 0) return Promise.resolve()
      return Promise.race([
        promise,
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, left)
          if (typeof timer === 'object' && 'unref' in timer) timer.unref()
        }),
      ])
    }
    await Promise.all(players.map(async (p) => {
      for (let i = 0; i < STOP_TRIES && (p.saving || p.pending_save !== null); i += 1) {
        if (performance.now() >= deadline) break
        await wait_until(p.saving ?? this.flush(p))
        // wait only after a failed one
        if (p.pending_save !== null && !p.saving && performance.now() < deadline) {
          const pause = Math.min(STOP_RETRY_MS, Math.max(0, deadline - performance.now()))
          if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause))
        }
      }
      if (p.pending_save !== null) console.error('party:save', `gave up on ${p.account_id}`, JSON.stringify(p.pending_save))
    }))
  }
}
