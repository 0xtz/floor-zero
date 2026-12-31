// the volumes this browser keeps. the game and the Settings page of the site read and write the same ones

export interface SoundSettings { sound: number; music: number; is_muted: boolean }

const STORE_KEY = 'floor_zero_sound'
export const DEFAULT_SOUND: SoundSettings = { sound: 0.6, music: 0.4, is_muted: false }

export function read_sound_settings(): SoundSettings {
  const settings = { ...DEFAULT_SOUND }
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
    for (const name of ['sound', 'music'] as const) if (saved?.[name] >= 0 && saved[name] <= 1) settings[name] = saved[name]
    settings.is_muted = saved?.is_muted === true
  } catch (error) { console.error('sound_settings:load', error) }
  return settings
}

export function save_sound_settings(settings: SoundSettings) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)) } catch (error) { console.error('sound_settings:save', error) }
}
