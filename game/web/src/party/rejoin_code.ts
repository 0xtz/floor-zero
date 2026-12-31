// the room this tab goes back to after a reload

const REJOIN_KEY = 'floor_zero_party_room'

export function save_rejoin_code(code: string) {
  try {
    if (code) sessionStorage.setItem(REJOIN_KEY, code)
    else sessionStorage.removeItem(REJOIN_KEY)
  } catch {
    // storage may be blocked
  }
}

export function read_rejoin_code() {
  try {
    return sessionStorage.getItem(REJOIN_KEY) ?? ''
  } catch {
    return ''
  }
}
