import { CAVE_FLOORS, MONSTERS } from '../data/game_data'
import { SpriteSheet } from './sprite_sheet'

export function CavesSection() {
  return (
    <section id="caves" className="band band_caves" aria-labelledby="caves_title">
      <div className="caves_backdrop" aria-hidden="true">
        <img
          className="caves_bg"
          src="/game/art/maps/deep_caves_boss.webp"
          alt=""
          width={2016}
          height={1344}
          loading="lazy"
          decoding="async"
        />
        <div className="caves_shade" />
      </div>

      <div className="section_inner">
        <div className="section_header">
          <h2 id="caves_title" className="section_heading">
            The Deep Caves
          </h2>
          <p className="section_intro">
            Ten floors down, with stronger monsters and more gold per magic stone the deeper you go. A mini boss waits on floor 5, a safe camp fire on floor 6, the boss on floor 10.
          </p>
        </div>

        <ol className="floors_shaft">
          {CAVE_FLOORS.map((entry) => {
            const monster = MONSTERS[entry.monster]
            return (
              <li
                key={entry.floor}
                className={entry.is_boss ? 'floor_row is_boss' : 'floor_row'}
              >
                <div className="floor_depth">
                  <span className="floor_label">Floor</span>
                  <span className="floor_number">{entry.floor}</span>
                </div>

                <div className="floor_monster">
                  <SpriteSheet
                    sheet={monster.sheet}
                    alt=""
                    class_name={entry.is_boss ? 'monster_boss' : 'monster_sprite'}
                  />
                  <div className="floor_monster_info">
                    <h3 className="floor_name">
                      {monster.name}
                      {entry.is_boss ? (
                        <span className="boss_tag">{entry.floor === 10 ? 'Boss' : 'Mini boss'}</span>
                      ) : null}
                    </h3>
                    <p className="floor_unlock">
                      {entry.is_boss
                        ? `Drops 1 magic stone worth ${monster.stone_gold} gold.`
                        : `${entry.kills_to_open} kills open the stairs when you are alone. Stones sell for ${monster.stone_gold} gold.`}
                    </p>
                    <p className="floor_hint">
                      {entry.other ? `Also ${MONSTERS[entry.other].name}. ` : ''}
                      Level {entry.level_hint}+ suggested.
                    </p>
                  </div>
                </div>

                <dl className="floor_stats">
                  <div className="floor_stat">
                    <dt>HP</dt>
                    <dd>{monster.hp}</dd>
                  </div>
                  <div className="floor_stat">
                    <dt>Attack</dt>
                    <dd>{monster.attack}</dd>
                  </div>
                  <div className="floor_stat">
                    <dt>Speed</dt>
                    <dd>{monster.speed}</dd>
                  </div>
                  <div className="floor_stat">
                    <dt>XP</dt>
                    <dd>{monster.xp}</dd>
                  </div>
                </dl>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
