import fs from 'node:fs'
import path from 'node:path'
import { allElements, childElements, classes } from '../lib/html.ts'
import { ensureReferences, linkable } from '../services/pages.ts'
import { screenNames, screenPath } from '../services/screens.ts'

/** The width of the column the screens put their content in, told by the class most of them share. */
function column(screens: string[], styles: string): string | undefined {
  const wrappers = screens.flatMap((source) => {
    const body = allElements(source).find((el) => el.tagName === 'body')
    const first = body && childElements(body)[0]
    return first ? [...new Set(classes(first))] : []
  })
  const shared = [...new Set(wrappers)].filter((c) => wrappers.filter((w) => w === c).length * 2 > screens.length)
  for (const name of shared) {
    const rule = new RegExp(`(?:^|[}\\s,])\\.${name}\\s*\\{[^}]*?(?<![\\w-])max-width:\\s*(\\d+px)`).exec(styles)
    if (rule) return rule[1]
  }
}

/**
 * A component's demo page as served to the app, shown as on the screens: with the component files
 * every screen loads, such as colours of the project's own and drawn icons, and a component of the
 * project in the screens' content column. The file itself stays as written.
 */
export function demoAsOnScreens(source: string, project: string, folder: string, name: string): string {
  const screens = screenNames(project).map((screen) => fs.readFileSync(path.join(project, screenPath(screen)), 'utf8'))
  if (!screens.length) return source
  const linked = screens.map(
    (screen) =>
      new Set([...screen.matchAll(/(?:href|src)="\.\.\/\.\.\/(project-components\/[^"]+)"/g)].map((m) => m[1])),
  )
  const common = [...linked[0]].filter((file) => linked.every((files) => files.has(file)))
  const page = ensureReferences(source, linkable(project), folder, name, common)
  if (!folder.startsWith('project-components/')) return page
  const styles = common.filter((f) => f.endsWith('.css') && fs.existsSync(path.join(project, f)))
  const width = column(screens, styles.map((f) => fs.readFileSync(path.join(project, f), 'utf8')).join('\n'))
  return width
    ? page.replace('</head>', () => `<style>body { max-width: ${width}; margin-inline: auto; }</style>\n</head>`)
    : page
}
