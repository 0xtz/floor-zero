// who the Guild offers a player in the room
import { AVATAR_OPTIONS } from '../shared/avatars'
import { FRESH_SAVE, type GameExports, SAVE_CAP } from '../shared/game_exports'
import type { HelperCard } from '../shared/party_protocol'
import { open_exports } from './room'

const LOOK_INDEX_BY_ID = new Map(AVATAR_OPTIONS.map((item, idx) => [item.id, idx]))

export function look_index_for(avatar_id: string): number {
  return LOOK_INDEX_BY_ID.get(avatar_id) ?? 0
}

// a hero who was never saved starts fresh
export function words_or_fresh(save_words: readonly number[] | null | undefined): readonly number[] {
  return save_words && save_words.length >= 13 ? save_words : FRESH_SAVE
}

export interface PlayerOffers {
  gold: number
  offer_num: number
  hero_level: number
  offers: HelperCard[]
}

const OFFER_WORDS_OUT = 19
const offer_instances = new WeakMap<
  WebAssembly.Module,
  { exports: GameExports; save_ptr: number; out_ptr: number; text_ptr: number }
>()

// asks surface.wasm directly for a player's Guild offers and available gold (never recomputed in TS)
export function read_party_offers(
  module: WebAssembly.Module,
  save_words: readonly number[] | null | undefined,
  avatar_id: string,
): PlayerOffers | null {
  let cached = offer_instances.get(module)
  if (!cached) {
    const e = open_exports(module)
    const save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    const out_ptr = e.blood_alloc(OFFER_WORDS_OUT * 4, 16) >>> 0
    const text_ptr = e.blood_alloc(256, 16) >>> 0
    if (!save_ptr || !out_ptr || !text_ptr) return null
    cached = { exports: e, save_ptr, out_ptr, text_ptr }
    offer_instances.set(module, cached)
  }
  const { exports: e, save_ptr, out_ptr, text_ptr } = cached
  const words = words_or_fresh(save_words)
  if (words.length > SAVE_CAP) return null
  new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
  const look = look_index_for(avatar_id)
  const count = e.read_surface_party_offers(save_ptr, words.length, look, out_ptr, OFFER_WORDS_OUT, text_ptr, 256) >>> 0
  if (count !== OFFER_WORDS_OUT) return null
  const out = new Uint32Array(e.memory.buffer, out_ptr, OFFER_WORDS_OUT)
  const text_len = out[2] ?? 0
  const raw_text = new TextDecoder().decode(new Uint8Array(e.memory.buffer, text_ptr, text_len))
  const lines = raw_text.trimEnd().split('\n')
  const offers: HelperCard[] = []
  for (let plate = 0; plate < 3; plate += 1) {
    const at = 4 + plate * 5
    const o_look = out[at] ?? 0
    const [name = '', role = '', rank = ''] = (lines[plate] ?? '').split('\t')
    offers.push({
      plate,
      look: o_look,
      hero: AVATAR_OPTIONS[o_look]?.id ?? AVATAR_OPTIONS[0].id,
      name,
      role,
      rank,
      level: out[at + 3] ?? 0,
      price: out[at + 4] ?? 0,
    })
  }
  return {
    gold: out[0] ?? 0,
    offer_num: out[1] ?? 0,
    hero_level: out[3] ?? 0,
    offers,
  }
}
