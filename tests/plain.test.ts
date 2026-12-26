import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allElements, attr } from '../server/lib/html.ts'
import { plain, replaceInPage } from '../server/lib/plain.ts'
import { assignedTexts, uncovered } from '../server/services/coverage.ts'
import { stateQuery } from '../shared/state.ts'

const PAGE = `<!doctype html>
<html lang="en">
  <body data-map-id="b">
    <ul class="list" data-map-id="u">
      <li data-map-id="l1" data-map-rev="r1">One</li>
      <li data-map-id="l2">Two</li>
    </ul>
    <p data-map-id="p1" class="note">Same</p>
    <div data-map-id="d"><p class="note" data-map-id="p2">Same text</p></div>
    <button type="button" data-map-key="save" data-map-id="s">Save</button>
    <template><span data-map-id="t">In a template</span></template>
    <script>const q = '[data-map-id="s"]'</script>
  </body>
</html>
`

/** The elements of a page with what was put on them, in order. */
const held = (source: string) =>
  allElements(source)
    .filter((el) => attr(el, 'data-map-id') || attr(el, 'data-map-rev'))
    .map((el) => `${el.tagName} ${attr(el, 'data-map-id')} ${attr(el, 'data-map-rev') ?? ''}`)

const edit = (old: string, next: string, source = PAGE) => replaceInPage(source, [{ old, new: next }], 'p.html')

test('leaves the generated attributes out of elements only', () => {
  const read = plain(PAGE)
  assert.doesNotMatch(read, /<[^>]* data-map-(id|rev)=/)
  assert.match(read, /const q = '\[data-map-id="s"\]'/)
  assert.match(read, /<button type="button" data-map-key="save">Save<\/button>/)
})

test('keeps every ID through an edit that changes nothing, wherever it starts and ends', () => {
  const read = plain(PAGE)
  let tried = 0
  for (let from = 0; from < read.length; from++) {
    for (let to = from + 1; to <= read.length; to++) {
      const old = read.slice(from, to)
      if (read.indexOf(old) !== from || read.indexOf(old, from + 1) >= 0) continue
      // Every length near the start, then a sample: all of them would take long.
      if (to - from > 40 && to % 7) continue
      // What a script names is told apart from an element's own only by more around it.
      if (old.includes('data-map-') && PAGE.indexOf(old) !== PAGE.lastIndexOf(old)) continue
      tried++
      assert.deepEqual(held(edit(old, old)), held(PAGE), JSON.stringify(old))
    }
  }
  assert.ok(tried > 5000)
})

test('keeps what elements had when their text, class or place changes', () => {
  assert.deepEqual(held(edit('<li>Two</li>', '<li class="b">Second</li>')), held(PAGE))
  assert.deepEqual(held(edit('class="note">Same</p>', 'class="other">Other</p>')), held(PAGE))
  const wrapped = edit('<p class="note">Same</p>', '<section>\n<p class="note">Same</p>\n</section>')
  assert.deepEqual(held(wrapped), held(PAGE))
  const added = edit('<li>Two</li>', '<li>Zero</li>\n      <li>Two</li>\n      <li>Three</li>')
  assert.deepEqual(held(added), held(PAGE))
  assert.match(added, /<li data-map-id="l2">Two/)
  const turned = edit('<li>One</li>\n      <li>Two</li>', '<li>Two</li>\n      <li>One</li>')
  assert.match(turned, /<li data-map-id="l2">Two/)
  assert.deepEqual(held(turned).slice(2, 4), ['li l2 ', 'li l1 r1'])
})

test('gives the ID of a removed element to no other', () => {
  const removed = edit('<li>One</li>\n      <li>Two</li>', '<li>Two</li>')
  assert.doesNotMatch(removed, /l1/)
  assert.match(removed, /<li data-map-id="l2">Two/)
  const other = edit('data-map-key="save">Save', 'data-map-key="send">Send')
  assert.doesNotMatch(other, /<button[^>]*data-map-id="s"/)
})

test('keeps a new data-map-rev over the old, and IDs written out', () => {
  assert.match(edit('<li>One</li>', '<li data-map-rev="r2">One</li>'), /<li data-map-rev="r2" data-map-id="l1">/)
  const exact = edit('<li data-map-id="l2">Two</li>', '<li>2</li>')
  assert.match(exact, /<li data-map-id="l2">2</)
})

test('refuses what is there twice as read, and IDs that are not there', () => {
  // Once with the ID in the way, twice without.
  assert.throws(() => edit('<p class="note"', '<p class="x"'), { code: 'editNotOnce' })
  assert.throws(() => edit('<li data-map-id="l9">Two</li>', ''), { code: 'editNotFound' })
  assert.throws(() => edit('<li>Nine</li>', ''), { code: 'editNotFound' })
  const windows = PAGE.replaceAll('\n', '\r\n')
  assert.deepEqual(held(edit('<li>One</li>\n      <li>Two', '<li>1</li>\n      <li>2', windows)), held(PAGE))
})

test('finds the texts a script writes whole, and tells which no state showed', () => {
  const script = `a.textContent = '確定刪除？'
    b.addEventListener('click', function () { b.textContent = '已複製連結' })
    c.textContent = on ? 'Follow' : "Following"
    d.textContent = '✕'
    e.textContent = 'Hello ' + name
    f.textContent = names[0]
    if (g.textContent === 'no') {}`
  const texts = assignedTexts(script)
  assert.deepEqual(texts, ['確定刪除？', '已複製連結', 'Follow', 'Following'])
  const hidden = [
    { id: 'outer', name: 'Sheet', inside: [] },
    { id: 'inner', name: 'Error', inside: ['outer'] },
  ]
  assert.deepEqual(uncovered({ hidden, texts }, [{ ids: [], texts: texts.slice(1) }]), [
    { kind: 'element', name: 'Sheet' },
    { kind: 'text', name: '確定刪除？' },
  ])
  assert.deepEqual(uncovered({ hidden, texts: [] }, [{ ids: ['outer'], texts: [] }]), [
    { kind: 'element', name: 'Error' },
  ])
})

test('puts the sample data of a state in the query and its hash after it', () => {
  const query = stateQuery({ storage: { 'ig-story': { a: 1 } }, hash: '#mine' })
  assert.match(query, /^\?as=[^#]+#mine$/)
  assert.deepEqual(JSON.parse(decodeURIComponent(query.slice(4, -5))), { storage: { 'ig-story': { a: 1 } } })
})
