export function PlayCtaSection() {
  return (
    <section className="band band_cta" aria-labelledby="cta_title">
      <div className="section_inner cta_inner">
        <h2 id="cta_title" className="cta_heading">
          Start at level 0
        </h2>
        <a className="play_button" href="/game/index.html">
          <span className="play_arrow" aria-hidden="true" />
          Play
        </a>
      </div>
    </section>
  )
}
