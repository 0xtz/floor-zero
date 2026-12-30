import { HERO_SHEET, LOOP_STEPS } from '../data/game_data'
import { ItemSprite } from './item_sprite'
import { SpriteSheet } from './sprite_sheet'

export function LoopSection() {
  return (
    <section id="loop" className="band band_loop" aria-labelledby="loop_title">
      <div className="section_inner">
        <h2 id="loop_title" className="section_heading">
          How a run works
        </h2>

        <ol className="loop_list">
          {LOOP_STEPS.map((step, index) => (
            <li key={step.id} className="loop_step">
              <div className="loop_top">
                <div className="loop_art" aria-hidden="true">
                  {step.sprite.kind === 'hero' ? (
                    <SpriteSheet sheet={HERO_SHEET} alt="" class_name="loop_hero_sprite" />
                  ) : (
                    <ItemSprite icon={step.sprite.icon} size_px={48} alt="" />
                  )}
                </div>
                <span className="loop_num">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="loop_copy">
                <h3 className="loop_step_title">{step.title}</h3>
                <p className="loop_step_text">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="loop_note">
          If you fall in the cave, you wake up in town. You keep your level, gold, and gear, and lose that trip&apos;s XP and magic stones.
        </p>
      </div>
    </section>
  )
}
