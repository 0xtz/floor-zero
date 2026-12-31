// whose hero is in this browser
import type { Marker, SaveStorage } from './types.ts'

export const SYNC_KEY = 'floor_zero_sync'

// only reading localStorage already throws when the browser blocks it
export function open_storage(): SaveStorage | null {
  try { return globalThis.localStorage } catch { return null }
}

export function read_marker(storage: SaveStorage | null): Marker | null {
  try {
    const raw = storage?.getItem(SYNC_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || typeof data.user_id !== 'string' || !data.user_id) {
      return null
    }
    return {
      user_id: data.user_id,
      synced: data.synced === true,
      updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
    }
  } catch {
    // storage may be blocked or corrupt
    return null
  }
}

export function write_marker(storage: SaveStorage | null, marker: Marker) {
  if (!marker?.user_id) return
  try {
    storage?.setItem(SYNC_KEY, JSON.stringify({
      user_id: marker.user_id,
      synced: marker.synced === true,
      updated_at: typeof marker.updated_at === 'string' ? marker.updated_at : null,
    }))
  } catch {
    // storage may be blocked
  }
}

export function clear_marker(storage: SaveStorage | null) {
  try {
    storage?.removeItem(SYNC_KEY)
  } catch {
    // storage may be blocked
  }
}
