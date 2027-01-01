import { type CSSProperties, useState } from 'react'
import { SKILLS } from '../../data/game_data'
import type { HeroStatsRow } from '../../lib/save-hero'
import { format_tenths, title_name_for } from '../../lib/titles'
import { type AvatarOption, get_hero_skills } from '../../shared/avatars'
import { SkillToggletip } from './skill_toggletip'

type PreviewPose = 'walk' | 'attack'
type PreviewFacing = 'front' | 'side' | 'back'

const FACING_ROW: Readonly<Record<PreviewFacing, number>> = {
  front: 0,
  back: 1,
  side: 2,
}

const POSE_OPTIONS: readonly { readonly id: PreviewPose; readonly label: string }[] = [
  { id: 'walk', label: 'Walk' },
  { id: 'attack', label: 'Attack' },
]

const FACING_OPTIONS: readonly { readonly id: PreviewFacing; readonly label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
]

export function HeroPreview({
  hero,
  user_name,
  stats,
  load_state,
}: Readonly<{
  hero: AvatarOption
  user_name: string
  stats: HeroStatsRow | null
  load_state: 'loading' | 'ready' | 'failed'
}>) {
  // 1. local state
  const [pose, set_pose] = useState<PreviewPose>('walk')
  const [facing, set_facing] = useState<PreviewFacing>('front')

  // 2. derived values
  const is_attack = pose === 'attack'
  const sheet_src = is_attack ? `/game/art/heroes_map/${hero.id}_1.webp` : hero.sprite_src
  const sheet_rows = is_attack ? 4 : 3
  const sprite_vars = {
    '--sprite_cols': 4,
    '--sprite_rows': sheet_rows,
    '--sprite_row': FACING_ROW[facing],
  } as CSSProperties

  const earned_set = new Set(stats?.skills ?? [])
  const hero_skills = get_hero_skills(hero.id)
  const active_title = title_name_for(stats?.chosen_title)
  const best_floor10 = stats?.best_floor10_tenths ? format_tenths(stats.best_floor10_tenths) : null

  const shown_stats = [
    { label: 'Level', value: String(stats?.level ?? 0) },
    { label: 'Floors', value: String(stats?.deepest_floor ?? 0) },
    { label: 'Gold', value: String(stats?.gold ?? 0) },
    ...(best_floor10 ? [{ label: 'Best F10', value: best_floor10 }] : []),
  ]

  return (
    <section className="settings_hero" aria-label="Your hero">
      {/* animated preview stage */}
      <div
        className="settings_stage"
        style={{ backgroundColor: hero.bg, borderColor: hero.border }}
      >
        {load_state === 'ready' ? (
          <div className="sprite_stage settings_sprite" style={sprite_vars}>
            <div className="sprite_shadow" style={{ top: '94%' }} aria-hidden="true" />
            <div className="sprite_frame">
              <img
                key={`${hero.id}-${pose}`}
                className={is_attack ? 'preview_sheet is_attack' : 'preview_sheet'}
                src={sheet_src}
                alt={`${hero.label} ${pose} preview facing ${facing}`}
                width={256}
                height={sheet_rows * 64}
                decoding="async"
              />
            </div>
          </div>
        ) : (
          <span className="settings_stage_placeholder" aria-hidden="true" />
        )}
      </div>

      {/* animation controls: pose and facing */}
      <div className="preview_controls" aria-label="Preview animation">
        <div className="preview_toggle_group" role="group" aria-label="Animation">
          {POSE_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={pose === item.id ? 'preview_toggle is_active' : 'preview_toggle'}
              aria-pressed={pose === item.id}
              onClick={() => set_pose(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="preview_toggle_group" role="group" aria-label="Facing">
          {FACING_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={facing === item.id ? 'preview_toggle is_active' : 'preview_toggle'}
              aria-pressed={facing === item.id}
              onClick={() => set_facing(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* identity */}
      <div className="settings_identity">
        <p className="settings_hero_name">{user_name || 'Your hero'}</p>
        {active_title ? <span className="settings_title_badge">{active_title}</span> : null}
      </div>

      {load_state === 'failed' ? (
        <p className="auth_error" role="alert">
          Could not load your hero. Reload the page to try again.
        </p>
      ) : load_state === 'loading' ? (
        <p className="auth_hint">Loading your hero...</p>
      ) : (
        <>
          <div className="settings_about">
            <h2 className="settings_class_name">{hero.label}</h2>
            <p className="settings_class_bio">{hero.description}</p>
          </div>

          {/* hero signature skills with ? toggletips */}
          <div className="settings_skill_block">
            <div className="settings_block_head">
              <h3>Hero skills</h3>
              <span className="settings_block_meta">Hover ? for details</span>
            </div>
            <ul className="settings_skill_list">
              {hero_skills.map((skill, index) => (
                <li key={skill.name} className="settings_skill_row">
                  <span className="settings_skill_main">
                    <kbd className="settings_keycap">{index === 0 ? 'V' : 'Z'}</kbd>
                    <span className="settings_skill_title">{skill.name}</span>
                    {index === 1 ? <span className="settings_skill_tag">Lv 4</span> : null}
                  </span>
                  <SkillToggletip
                    label={skill.name}
                    badge={skill.key}
                    effect={`${skill.text.charAt(0).toUpperCase()}${skill.text.slice(1)}.`}
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* hero stats */}
          <dl className="settings_stats">
            {shown_stats.map((stat) => (
              <div key={stat.label}>
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>

          {/* earned play-style skills with ? toggletips */}
          <div className="settings_skill_block">
            <div className="settings_block_head">
              <h3>Earned skills</h3>
              <span className="settings_block_meta settings_num">
                {earned_set.size} / {SKILLS.length}
              </span>
            </div>
            <ul className="settings_skill_list">
              {SKILLS.map((skill) => {
                const is_earned = earned_set.has(skill.name)
                return (
                  <li
                    key={skill.id}
                    className={is_earned ? 'settings_skill_row is_earned' : 'settings_skill_row is_locked'}
                  >
                    <span className="settings_skill_main">
                      <span
                        className={is_earned ? 'settings_skill_dot is_earned' : 'settings_skill_dot'}
                        aria-hidden="true"
                      />
                      <span className="settings_skill_title">{skill.name}</span>
                    </span>
                    <SkillToggletip
                      label={skill.name}
                      badge={is_earned ? 'Earned' : 'Locked'}
                      effect={skill.effect}
                      unlock_rule={skill.unlock_rule}
                      is_unlocked={is_earned}
                    />
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
