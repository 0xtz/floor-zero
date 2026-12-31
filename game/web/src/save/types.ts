// a saved hero and whose he is

// the numbers of a hero, as read_surface_save writes them
export type Words = number[]
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
// whose save is in this browser, and if the account has it too
export interface Marker { user_id: string; synced: boolean; updated_at: string | null }
export interface Kept { words: Words; marker: Marker | null }
export interface Profile { signed_in: boolean; user_name: string; avatar_id: string }
export interface HeroChoice { local_words: Words | null; remote_words: Words | null }
// what /api/stats answers. the edge to the server: every field is checked before it is used
export interface StatsRow { user_id?: string; avatar_id?: string; save_words?: Words | null; updated_at?: string }
export interface StatsAnswer { signed_in?: boolean; in_party?: boolean; user?: { id?: string; name?: string } | null; stats?: StatsRow | null }
