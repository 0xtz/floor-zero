// tells the player that the game cannot run
import { el, setText } from './events.ts'

export function fail(err: unknown) {
  setText('status', 'Preview unavailable')
  const errEl = el<HTMLDialogElement>('error')
  if (errEl) {
    el('error_detail')!.textContent = (err as Error | null)?.message ?? String(err)
    if (!errEl.open) errEl.showModal()
  }
}
