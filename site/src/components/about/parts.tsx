// the pieces every part of the About page is made of
import type { ReactNode } from 'react'

export const sec = (ms: number) => ms / 1000

export function Band({ id, title, alt = false, children }: Readonly<{ id: string; title: string; alt?: boolean; children: ReactNode }>) {
  return (
    <section id={id} className={alt ? 'band about_band about_band_alt' : 'band about_band'} aria-labelledby={`${id}_title`}>
      <div className="section_inner about_text">
        <h2 id={`${id}_title`} className="section_heading">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

export function Table({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="about_scroll">
      <table className="about_table" aria-label={label}>
        {children}
      </table>
    </div>
  )
}

export function Keys({ keys }: Readonly<{ keys: readonly string[] }>) {
  return (
    <>
      {keys.map((key, i) => (
        <span key={key}>
          {i > 0 ? ' or ' : ''}
          <kbd>{key}</kbd>
        </span>
      ))}
    </>
  )
}
