/**
 * Every problem the server can report. The server sends the code and its values, so the
 * web app can translate it. Agents get the English text.
 */
const messages = {
  internal: 'Something went wrong',
  forbidden: 'Forbidden',
  notFound: 'Not found',
  loadFailed: 'Cannot load the project',
  unknownAction: 'Unknown action',
  invalidInput: 'Invalid input: {{detail}}',
  openFirst: 'Open a project first',
  outsideProject: 'Path is outside the project',
  fullPathNeeded: 'Enter the full path of a folder',
  badProjectName: 'Enter a project name without slashes',
  projectNotEmpty: 'That project already has files. Open it, or pick another name',
  notAProject: 'This is not a MAP project',
  textFileOnly: 'Only .html, .css, .json, .md, .svg and .yaml files',
  noScript: 'JavaScript is not allowed',
  badName: 'Use letters, numbers, spaces, - or _ in names',
  nameUsed: 'That name is already used',
  screenNotFound: 'Screen not found',
  templateNotFound: 'Template not found',
  lastScreen: 'A project needs at least one screen',
  elementNotOnScreen: 'Element not found on that screen',
  requestNotFound: 'Request {{id}} not found',
  emptyComment: 'Write what should change',
  unknownState: 'Unknown state',
  badStatus: 'Status is {{statuses}}',
  noOpenRequests: 'There are no open requests',
  versionNotFound: 'Version not found',
  mapNotJson: 'map.json is not valid JSON',
  invalidMap: 'map.json: {{detail}}',
  badKind: 'Kind is page or modal',
  badLinkType: 'Type is open-modal, navigate, show, hide or toggle',
  targetsNeeded: 'Name at least one block to change (targets)',
  targetNotFound: 'Block {{id}} is not on that screen',
  targetConflict: 'A block cannot be in two of show, hide and toggle',
  bodyNotHidden: 'The whole page cannot be hidden',
  interactionNotFound: 'Interaction not found',
  badComponentName: 'Use lowercase letters, numbers and -',
  componentNotFound: 'Component not found',
  componentExists: 'That component already exists',
  componentHasScript: 'Components cannot contain JavaScript',
  componentOneRoot: 'A component must have exactly one root element',
  wholePage: 'The whole page cannot be a component',
  noPlaceForComponent: 'The screen has no place for a component',
  yaml: 'YAML error: {{detail}}',
  termsNotMap: 'Terminology must be a YAML map',
  termNeedsWord: '{{term}} needs a language and a word, such as "en: Save"',
  avoidNotList: '{{term}}: avoid must be a list, such as [Create, New]',
  tokensNotMap: 'Tokens must be a YAML map',
  badValue: 'That value cannot be used: {{value}}',
  badTokenName: 'Use lowercase letters, numbers and - in names: {{name}}',
  singleValue: '{{name}} needs a single value',
  duplicateToken: '{{name}} is listed twice',
  badFontName: 'Invalid font name: {{name}}',
  fontOutsideAssets: 'Fonts must be in ../assets/: {{name}}',
  tokenInUse: '{{name}} is still used in {{files}}',
  tokenNotFound: 'Token {{name}} not found',
  tokenNameExample: 'Use a name such as --color-accent',
  tokenExists: 'That token already exists',
  fontFileType: 'Use a .woff2, .woff, .ttf or .otf file',
  fontNameNeeded: 'Enter a font name',
  fontExists: 'That font already exists',
  systemFile:
    '{{file}} belongs to the design system. Use save_tokens, save_terminology, save_styles, create_component or update_component',
  screenStylesheets: 'A screen links ../styles/tokens.css and ../styles/components.css, and no other style sheet',
  screenStyleTag: 'A screen cannot have its own <style>. Styles belong to the design system (save_styles)',
  screenStyleAttribute:
    'A screen cannot style an element itself (a style attribute on <{{tag}}>). Use a class of the design system',
  screenAvoidedWord: 'The terminology says to avoid "{{word}}". Use "{{use}}"',
  screenComponent:
    'A copy of the component "{{name}}" differs from the design system. Use insert_component or update_component',
}

export type ErrorCode = keyof typeof messages
export type ErrorParams = Record<string, string | number>
export const ERRORS: Record<ErrorCode, string> = messages

export const errorMessage = (code: ErrorCode, params: ErrorParams = {}) =>
  ERRORS[code].replace(/\{\{(\w+)\}\}/g, (_all, name: string) => String(params[name] ?? ''))
