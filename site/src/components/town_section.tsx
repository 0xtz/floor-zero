import { TOWN_LANDMARKS } from '../data/game_data'

export function TownSection() {
  return (
    <section id="town" className="band band_town" aria-labelledby="town_title">
      <div className="section_inner town_layout">
        <div className="town_map_wrap">
          <div className="town_frame">
            <img
              className="town_map"
              src="/game/art/maps/town.webp"
              alt="Top-down pixel-art map of the town showing the north dungeon gate, the campfire west of the main road, and the Guild stall on the east side."
              width={2160}
              height={1512}
              loading="lazy"
              decoding="async"
            />
            {TOWN_LANDMARKS.map((landmark) => (
              <span
                key={landmark.id}
                className={`town_pin town_pin_${landmark.id}`}
                style={{
                  left: `${landmark.x_percent}%`,
                  top: `${landmark.y_percent}%`,
                }}
                aria-hidden="true"
              >
                {landmark.id === 'gate' ? 'Gate' : landmark.name}
              </span>
            ))}
          </div>
        </div>

        <div className="town_copy">
          <h2 id="town_title" className="section_heading">
            The town
          </h2>
          <p className="section_intro">
            Every trip starts and ends inside these walls.
          </p>

          <dl className="town_legend">
            {TOWN_LANDMARKS.map((landmark) => (
              <div key={landmark.id} className="town_legend_row">
                <dt className="town_legend_name">{landmark.name}</dt>
                <dd className="town_legend_desc">{landmark.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}
