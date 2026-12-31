// which hero counts, the one here or the one of the account
import { is_fresh_hero, words_equal } from './hero_words.ts'
import type { HeroChoice, Marker } from './types.ts'

// decides what to do on boot when signed in:
// 'synced' (same words), 'local' (keep and upload), 'cloud' (load account), 'ask', 'fresh'
export function decide_sync({ user_id, local_words, remote_words, remote_updated_at, marker }: HeroChoice & {
  user_id: string | null
  remote_updated_at: string | null
  marker: Marker | null
}): 'synced' | 'local' | 'cloud' | 'ask' | 'fresh' {
  const has_remote = Array.isArray(remote_words) && remote_words.length >= 13
  const has_local = Array.isArray(local_words) && local_words.length >= 13
  const marker_user = typeof marker?.user_id === 'string' && marker.user_id.length > 0
    ? marker.user_id
    : null
  const is_other_account = marker_user !== null && marker_user !== (user_id ?? null)

  // another account's local hero must never be uploaded to this one
  if (is_other_account) return has_remote ? 'cloud' : 'fresh'

  if (!has_remote) return 'local'
  if (has_local && words_equal(local_words, remote_words)) return 'synced'
  if (!has_local || is_fresh_hero(local_words)) return 'cloud'

  const is_same_account = marker_user !== null && marker_user === user_id
  if (is_same_account) {
    if (marker!.synced === true) return 'cloud'
    if (marker!.synced === false && marker!.updated_at != null && marker!.updated_at === remote_updated_at) {
      return 'local'
    }
  }

  return 'ask'
}
