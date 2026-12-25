import { ICONS } from './icons.ts'

/** One of the line drawings, beside a label or alone in a button. */
export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}
