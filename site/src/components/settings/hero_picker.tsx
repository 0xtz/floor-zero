import { AVATAR_OPTIONS, type AvatarOption } from '../../shared/avatars'

export function HeroPicker({
  avatar_id,
  saved_avatar_id,
  selected_hero,
  avatar_status,
  is_ready,
  is_locked,
  on_pick,
  on_save,
  on_reset,
}: Readonly<{
  avatar_id: string
  saved_avatar_id: string
  selected_hero: AvatarOption
  avatar_status: string
  is_ready: boolean
  is_locked: boolean
  on_pick: (id: string) => void
  on_save: () => void
  on_reset: () => void
}>) {
  const is_hero_changed = avatar_id !== saved_avatar_id

  return (
    <section className="settings_group" aria-labelledby="settings_look">
      <div className="settings_group_head">
        <div className="settings_group_title_row">
          <h2 id="settings_look">Hero</h2>
          <span className="settings_group_count">{AVATAR_OPTIONS.length} looks</span>
        </div>
        <span className="settings_status" role="status">
          {avatar_status || (is_hero_changed ? 'Unsaved change' : '')}
        </span>
      </div>

      <div className="avatar_grid" role="group" aria-labelledby="settings_look">
        {AVATAR_OPTIONS.map((option) => {
          const is_active = is_ready && avatar_id === option.id
          const is_saved = is_ready && saved_avatar_id === option.id
          return (
            <button
              key={option.id}
              type="button"
              className={is_active ? 'avatar_tile is_active' : 'avatar_tile'}
              aria-pressed={is_active}
              disabled={is_locked}
              onClick={() => on_pick(option.id)}
            >
              <span
                className="avatar_sprite"
                style={{
                  backgroundColor: option.bg,
                  backgroundImage: `url(${option.sprite_src})`,
                }}
                aria-hidden="true"
              />
              <span className="avatar_tile_name">{option.label}</span>
              {is_saved ? <span className="avatar_saved_dot" aria-label="Currently saved" title="Saved hero" /> : null}
            </button>
          )
        })}
      </div>

      <div className="settings_save_row">
        <span className="auth_hint">
          {is_hero_changed
            ? `Previewing ${selected_hero.label}. Save to use in the dungeon.`
            : 'Click any hero to preview their walk, attack, and skills.'}
        </span>
        <div className="settings_save_actions">
          {is_hero_changed ? (
            <button
              type="button"
              className="btn_secondary_sm"
              disabled={is_locked}
              onClick={on_reset}
            >
              Reset
            </button>
          ) : null}
          <button
            type="button"
            className={is_hero_changed ? 'btn_primary_sm' : 'btn_secondary_sm'}
            disabled={is_locked || !is_hero_changed}
            onClick={on_save}
          >
            Save hero
          </button>
        </div>
      </div>
    </section>
  )
}
