const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { renderToStaticMarkup } = require('react-dom/server')

// Render the actual public GET forms with controlled directory reads only.
const levels = [{ id: 'level-1', name: 'Grade 1' }, { id: 'level-2', name: 'Grade 2' }]
const subjects = [{ id: 's', slug: 'math', name: 'Math' }]
const locations = [{ slug: 'west', name: 'West' }]
async function directory(page, params) {
  const fileName = `features/storefront/screens/${page === 'programs' ? 'ProgramsPage' : 'TutorsPages'}.tsx`
  const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  })
  assert.equal(diagnostics.length, 0)
  const requests = []
  const read = async filter => {
    requests.push(filter)
    return { value: { levels, subjects, locations, programs: [], tutors: [] } }
  }
  const imports = {
    'react/jsx-runtime': require('react/jsx-runtime'), 'next/link': { default: 'a' }, 'next/navigation': {},
    '../lib/data': { getBusiness: async () => null, getPrograms: read, getTutors: read },
    '../components/cards': {}, '../components/states': { Empty: 'div', PageHead: 'header' },
    '../lib/format': { MODE_LABEL: { online: 'Online', in_home: 'At home' } },
  }
  const out = {}
  Function('exports', 'require', outputText)(out, name => {
    assert.ok(Object.hasOwn(imports, name), name)
    return imports[name]
  })
  const view = await (page === 'programs' ? out.default : out.TutorsPage)({ searchParams: Promise.resolve(params) })
  function find(node) {
    if (Array.isArray(node)) return node.map(find).find(Boolean)
    if (node?.type === 'form') return node
    if (node?.props) return find(node.props.children)
  }
  const form = find(view)
  assert.equal(form.props.action, `/${page}`)
  assert.equal(form.props.method, 'get')
  assert.equal(requests.length, 1)
  return { key: form.key, html: renderToStaticMarkup(form), filter: requests[0] }
}

test('an accepted level ID selects the matching grade instead of silently resetting to Any', async () => {
  const result = await directory('programs', { level: 'level-2' })
  assert.equal(result.filter.level, 'level-2')
  assert.match(result.html, /<option value="Grade 2" selected="">Grade 2<\/option>/)
})

test('level names and repeated parameters keep first-value semantics', async () => {
  const result = await directory('programs', { level: ['Grade 1', 'Grade 2'] })
  assert.equal(result.filter.level, 'Grade 1')
  assert.match(result.html, /<option value="Grade 1" selected="">Grade 1<\/option>/)
})

for (const page of ['programs', 'tutors']) {
  test(`${page}: clear and history navigation remount uncontrolled selects only for changed filters`, async () => {
    const params = page === 'programs' ? { level: 'Grade 1' } : { location: 'west' }
    const chosen = await directory(page, { ...params, subject: 'math', mode: 'online' })
    const cleared = await directory(page, {})
    assert.notEqual(chosen.key, cleared.key)
    assert.doesNotMatch(cleared.html, /Clear filters/)
    assert.equal(chosen.key, (await directory(page, { mode: 'online', subject: 'math', ...params, other: 'x' })).key)
    assert.notEqual(chosen.key, (await directory(page, { ...params, subject: 'math' })).key)
    assert.notEqual(chosen.key, (await directory(page, { ...params, mode: 'online' })).key)
    assert.notEqual(chosen.key, (await directory(page, { subject: 'math', mode: 'online' })).key)
  })
}
