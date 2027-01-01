import type { SoundSettings } from '../../shared/sound_settings'

const VOLUME_ROWS = [
  { key: 'sound', label: 'Sounds' },
  { key: 'music', label: 'Music' },
] as const

export function SoundSection({
  sound,
  on_change,
}: Readonly<{
  sound: SoundSettings
  on_change: (change: Partial<SoundSettings>) => void
}>) {
  return (
    <section className="settings_group" aria-labelledby="settings_sound">
      <div className="settings_group_head">
        <h2 id="settings_sound">Sound</h2>
        <label className="settings_mute">
          <input
            type="checkbox"
            checked={sound.is_muted}
            onChange={(event) => on_change({ is_muted: event.target.checked })}
          />
          Mute all
        </label>
      </div>

      <div className={sound.is_muted ? 'settings_volume_list is_muted' : 'settings_volume_list'}>
        {VOLUME_ROWS.map(({ key, label }) => (
          <label key={key} className="settings_volume">
            <span>{label}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sound[key]}
              onChange={(event) =>
                on_change({ [key]: event.target.valueAsNumber, is_muted: false })
              }
            />
            <span className="settings_volume_value">
              {sound.is_muted ? 'Off' : `${Math.round(sound[key] * 100)}%`}
            </span>
          </label>
        ))}
      </div>

      <p className="auth_hint">
        Kept in this browser. If the game is already open, reload it to hear the change.
      </p>
    </section>
  )
}
