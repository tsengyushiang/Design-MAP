import { attr, classes, type Element } from './html.ts'

const PART = /^(?:([a-z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([\w-]+)))?\])/i

/** One compound selector as tests, or nothing where it holds more than is understood. */
function compound(source: string) {
  const tests: ((el: Element) => boolean)[] = []
  for (let rest = source; rest;) {
    const found = PART.exec(rest)
    if (!found) return null
    const [all, tag, id, name, attribute, double, single, bare] = found
    const value = double ?? single ?? bare
    if (tag) tests.push((el) => el.tagName === tag.toLowerCase())
    else if (id) tests.push((el) => attr(el, 'id') === id)
    else if (name) tests.push((el) => classes(el).includes(name))
    else tests.push((el) => (value === undefined ? attr(el, attribute) !== undefined : attr(el, attribute) === value))
    rest = rest.slice(all.length)
  }
  return tests.length ? (el: Element) => tests.every((test) => test(el)) : null
}

/**
 * The elements a CSS selector names, of tags, #ids, .classes, [attributes], descendants and
 * children. None for a selector with anything else.
 */
export function select(elements: Element[], selector: string): Element[] {
  const words =
    selector
      .trim()
      .replace(/\s*>\s*/g, ' >')
      .match(/(?:\[[^\]]*\]|[^\s[])+/g) ?? []
  const steps = words.map((word) => ({ child: word.startsWith('>'), test: compound(word.replace(/^>/, '')) }))
  if (!steps.length || steps.some((s) => !s.test)) return []
  const fits = (el: Element, i: number): boolean => {
    if (!steps[i].test!(el)) return false
    if (!i) return true
    for (let up = el.parentNode; up && 'tagName' in up; up = up.parentNode) {
      if (fits(up, i - 1)) return true
      if (steps[i].child) break
    }
    return false
  }
  return elements.filter((el) => fits(el, steps.length - 1))
}
