const hex = (color: string) => {
  const match = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(color)
  if (!match) return color
  if (match[4] === '0') return 'transparent'
  return `#${match
    .slice(1, 4)
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('')}`
}

/** The parts of a style as the preview reports it: "background rgb(..); color ..; font ..". */
export function parseStyle(style: string) {
  const parts = Object.fromEntries(
    style.split('; ').map((part) => [part.slice(0, part.indexOf(' ')), part.slice(part.indexOf(' ') + 1)]),
  )
  const [weight = '', size = '', ...family] = (parts.font ?? '').split(' ')
  return {
    background: hex(parts.background ?? ''),
    color: hex(parts.color ?? ''),
    weight,
    size,
    family: family.join(' '),
    padding: parts.padding ?? '',
    radius: parts.radius ?? '',
    border: parts.border ?? '',
  }
}
