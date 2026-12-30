import { SKILLS } from '../data/game_data'

export function SkillsSection() {
  return (
    <section id="skills" className="band band_skills" aria-labelledby="skills_title">
      <div className="section_inner">
        <div className="section_header">
          <h2 id="skills_title" className="section_heading">
            Skills earned by playing
          </h2>
          <p className="section_intro">
            You start at level 0 with no skills. How you fight unlocks the three below.
          </p>
        </div>

        <div className="skills_strip">
          {SKILLS.map((skill) => (
            <article key={skill.id} className="skill_column">
              <h3 className="skill_name">{skill.name}</h3>
              <p className="skill_unlock">{skill.unlock_rule}</p>
              <p className="skill_effect">{skill.effect}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
