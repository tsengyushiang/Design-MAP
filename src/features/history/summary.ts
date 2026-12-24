import type { Comment, VersionChange } from '../../../shared/types.ts'

const SCREEN = /^(?:features\/([^/]+)\/|screens\/([^/]+)\.html$)/

export const screenOfFile = (file: string) => {
  const match = SCREEN.exec(file)
  return match?.[1] ?? match?.[2]
}

const KINDS = [
  [/^styles\/tokens\./, 'tokens'],
  [/^styles\//, 'styles'],
  [/^index\.html$/, 'index'],
  [/^assets\/fonts\//, 'fonts'],
  [/^assets\//, 'assets'],
  [/^components\//, 'components'],
  [/^templates\//, 'templates'],
  [/^map\.json$/, 'map'],
  [/^terminology\.yaml$/, 'terminology'],
  [/^README\.md$/, 'rules'],
] as const

export type FileKind = (typeof KINDS)[number][1] | 'other'

/** What changed, in words: screens by name, everything else by what it is for. No repeats. */
export function describeFiles(files: string[], words: (kind: FileKind) => string): string[] {
  const describe = (file: string) => screenOfFile(file) ?? words(KINDS.find(([p]) => p.test(file))?.[1] ?? 'other')
  return [...new Set(files.map(describe))]
}

/** Screens that a version added or removed as a whole. */
export function wholeScreens({ base, screens, previousScreens }: VersionChange) {
  if (!base) return { added: [], removed: [] }
  return {
    added: screens.filter((s) => !previousScreens.includes(s)),
    removed: previousScreens.filter((s) => !screens.includes(s)),
  }
}

/** The screens of a version: those that changed first, then the start screen. */
export function screensByChange(change: VersionChange, start: string): string[] {
  const first = [
    ...change.changed.map((c) => c.screen),
    ...change.removed.map((r) => r.screen),
    ...change.files.map(screenOfFile),
    start,
  ]
  const exists = (screen: string | undefined): screen is string => !!screen && change.screens.includes(screen)
  // Removed screens stay listed, so they can be seen as they were.
  return [...new Set([...first.filter(exists), ...change.screens, ...change.previousScreens])]
}

/** Sent comments that existed before this version and are still not reflected in it. */
export const notChangedYet = (comments: Comment[], change: VersionChange) =>
  comments.filter((c) => c.status === 'sent' && c.version < change.number && !change.revs.includes(c.id))

/** The numbers shown on comment badges. */
export const commentNumbers = (ids: string[]) => ids.map((id) => id.slice(1)).join(', ')

/** Whether the version changed how screens look without touching an element. */
export const onlyLookChanged = (change: VersionChange) =>
  !change.changed.length && !change.removed.length && change.files.some((f) => /^(styles|assets)\//.test(f))

/** Whether any screen can look different from the version before. */
export const looksDifferent = (change: VersionChange) =>
  change.changed.length > 0 ||
  change.removed.length > 0 ||
  change.files.some((f) => /^(screens|styles|assets)\//.test(f))
