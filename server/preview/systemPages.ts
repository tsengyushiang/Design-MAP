import type { Term, Token } from '../../shared/types.ts'

/**
 * The tokens and the terminology of the design system as pages, so that they are looked at and
 * commented on the way components are. Each is one variant; a row is found again by its key.
 */
const KINDS = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'space', 'radius', 'shadow']

/** The property that shows what a token of each kind does. */
const PROPERTY: Record<string, string> = {
  color: 'background',
  'font-family': 'font-family',
  'font-size': 'font-size',
  'font-weight': 'font-weight',
  'line-height': 'line-height',
  space: 'width',
  radius: 'border-radius',
  shadow: 'box-shadow',
}
const TEXT = ['font-family', 'font-size', 'font-weight', 'line-height']

const WORDS = {
  en: {
    color: 'Colours',
    'font-family': 'Fonts',
    'font-size': 'Font sizes',
    'font-weight': 'Font weights',
    'line-height': 'Line heights',
    space: 'Spacing',
    radius: 'Corners',
    shadow: 'Shadows',
    other: 'Other',
    none: 'No description yet',
    own: 'This project',
    system: 'Design system',
    sample: 'Aa Bb 123',
    paragraph: 'Lines of text sit this far apart. Read two or three to judge.',
    term: 'Term',
    use: 'Use',
    avoid: 'Avoid',
    note: 'Note',
    empty: 'No terms yet.',
  },
  'zh-Hant': {
    color: '顏色',
    'font-family': '字型',
    'font-size': '字級',
    'font-weight': '字重',
    'line-height': '行高',
    space: '間距',
    radius: '圓角',
    shadow: '陰影',
    other: '其他',
    none: '尚未填寫使用時機',
    own: '本專案',
    system: '設計系統',
    sample: '永和九年 Aa 123',
    paragraph: '每一行之間隔這麼遠。多讀兩三行才看得出來是否合適。',
    term: '項目',
    use: '使用',
    avoid: '避免',
    note: '說明',
    empty: '還沒有用詞。',
  },
}
const words = (lang: unknown) => (lang === 'zh-Hant' ? WORDS['zh-Hant'] : WORDS.en)

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const STYLE = `
body { margin: 0; padding: 0 24px 24px; background: #fff; color: #0f172a; font: 14px/1.5 system-ui, sans-serif; }
h2 { font-size: 14px; margin: 20px 0 0; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; gap: 24px; align-items: center; padding: 8px 0; border-bottom: 1px solid #e2e8f0; }
p { margin: 0; color: #64748b; }
em { padding: 1px 6px; border-radius: 8px; background: #ede9fe; color: #5b21b6; font-size: 12px; font-style: normal; }
.specimen { flex: none; width: min(160px, 35%); overflow: hidden; }
li > div { min-width: 0; overflow-wrap: anywhere; }
.specimen i { display: block; width: 64px; height: 40px; }
.color i { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; }
.space i { max-width: 100%; height: 16px; background: #8b5cf6; }
.radius i { height: 48px; border: 2px solid #7c3aed; background: #f5f3ff; }
.shadow { padding: 12px; }
.shadow i { background: #fff; }
table { width: 100%; border-collapse: collapse; margin-top: 16px; text-align: left; }
th, td { padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; }
.table-scroll { overflow-x: auto; }
@media (max-width: 420px) {
  li { flex-direction: column; gap: 4px; align-items: flex-start; }
  .specimen { width: 100%; }
}
`

const page = (lang: unknown, body: string) => `<!doctype html>
<html lang="${lang === 'zh-Hant' ? 'zh-Hant' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="styles/tokens.css">
<style>${STYLE}</style>
</head>
<body>
<section data-variant="default">
${body}
</section>
</body>
</html>
`

export function tokensPage(tokens: Token[], lang: unknown): string {
  const say = words(lang)
  const kindOf = ({ name }: Token) => KINDS.find((k) => name === `--${k}` || name.startsWith(`--${k}-`)) ?? 'other'
  const groups = Map.groupBy(tokens, kindOf)
  const sections = [...KINDS, 'other'].flatMap((kind) => {
    const group = groups.get(kind)
    if (!group) return []
    const rows = group.map((token) => {
      const style = PROPERTY[kind] ? ` style="${PROPERTY[kind]}: var(${escape(token.name)})"` : ''
      const specimen = TEXT.includes(kind)
        ? `<span${style}>${escape(kind === 'line-height' ? say.paragraph : say.sample)}</span>`
        : `<i${style}></i>`
      // A value of the project's own, with the design system's told when pointed at.
      const own =
        token.system === undefined
          ? ''
          : ` <em title="${escape(token.system && `${say.system}: ${token.system}`)}">${say.own}</em>`
      return `<li data-map-key="${escape(token.name)}"><span class="specimen ${kind}">${specimen}</span><div><b>${escape(token.name)}</b> <code>${escape(token.value)}</code>${own}<p>${escape(token.description ?? say.none)}</p></div></li>`
    })
    return [`<h2>${say[kind as 'other']}</h2>\n<ul>\n${rows.join('\n')}\n</ul>`]
  })
  return page(lang, sections.join('\n'))
}

export function terminologyPage(terms: Term[], lang: unknown): string {
  const say = words(lang)
  if (!terms.length) return page(lang, `<p>${say.empty}</p>`)
  const languages = [...new Set(terms.flatMap((t) => Object.keys(t.words)))]
  const head = [say.term, ...languages.map((l) => `${say.use} (${l})`), say.avoid, say.note]
  const rows = terms.map(
    (t) =>
      `<tr data-map-key="${escape(t.key)}">${[t.key, ...languages.map((l) => t.words[l] ?? ''), t.avoid.join(', '), t.note ?? ''].map((c) => `<td>${escape(c)}</td>`).join('')}</tr>`,
  )
  return page(
    lang,
    `<div class="table-scroll">\n<table>\n<thead><tr>${head.map((h) => `<th>${escape(h)}</th>`).join('')}</tr></thead>\n<tbody>\n${rows.join('\n')}\n</tbody>\n</table>\n</div>`,
  )
}
