// Staff assessment booking: the real page, form, action and GraphQL reader, answered from the real schema.
// Only sign-in, the rows and the UI shells are stand-ins; nothing is booked.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { buildSchema, graphql } = require('graphql')

const ROOT = path.resolve(__dirname, '..')
const schema = buildSchema(fs.readFileSync(path.join(ROOT, 'schema.graphql'), 'utf8'))
const h = React.createElement
const show = ({ title, actions, children }) => h('div', null, title, actions, children)
const matches = (row, where) => Object.entries(where ?? {}).every(([field, rule]) => row[field] === rule.equals)

const ROWS = {
  assessments: [{ id: 'visit', status: 'scheduled', kind: 'initial', scheduledAt: '2032-03-04T14:00:00.000Z', student: { id: 'sam', firstName: 'Sam', lastName: 'Lee' }, results: [] }],
  students: [{ id: 'sam', firstName: 'Sam', lastName: 'Lee', family: { id: 'lee', name: 'Lee family' } }],
  programs: [{ id: 'draft', name: 'Draft maths', status: 'draft' }, { id: 'maths', name: 'Maths', status: 'published' }, { id: 'old', name: 'Old maths', status: 'archived' }],
  tutors: [{ id: 'ana', displayName: 'Ana', status: 'active' }, { id: 'ben', displayName: 'Ben', status: 'paused' }],
  locations: [{ id: 'centre', name: 'Centre', status: 'active' }, { id: 'shut', name: 'Shut', status: 'closed' }],
}

/** `rows` replaces lists by name; a list named in `failed` errors while the rest load. */
function app({ rows = {}, failed = [], down = false, refusal } = {}) {
  const loaded = new Map(), sent = [], refreshed = []
  const lists = { ...ROWS, ...rows }
  const root = Object.fromEntries(Object.keys(lists).map(name => [name, ({ where }) => {
    if (failed.includes(name)) throw new Error('database unavailable')
    return lists[name].filter(row => matches(row, where))
  }]))
  root.staffBookAssessment = input => { sent.push(input); return refusal ? { success: false, error: refusal } : { success: true, id: 'new' } }
  const answer = async (_url, { body }) => {
    if (down) throw new Error('offline')
    const { query: source, variables: variableValues } = JSON.parse(body)
    const result = await graphql({ schema, source, variableValues, rootValue: root })
    return { json: async () => JSON.parse(JSON.stringify(result)) }
  }
  const field = name => props => h(name, { id: props.id, name: props.name, required: props.required })
  const ports = {
    'next/link': { __esModule: true, default: ({ href, children }) => h('a', { href }, children) },
    'next/cache': { revalidatePath: route => refreshed.push(route) },
    '@/features/dashboard/lib/cookies': { getAuthHeaders: async () => ({}) },
    '@/features/dashboard/lib/getBaseUrl': { getServerGraphQLTarget: async () => ({ endpoint: 'local', fetch: answer }) },
    '@/features/dashboard/components/PageContainer': { PageContainer: ({ children }) => h('main', null, children) },
    '@/components/ui/input': { Input: field('input') }, '@/components/ui/textarea': { Textarea: field('textarea') },
    '@/features/platform/lib/ui': {
      DataTable: show, Empty: show, PageHeader: show, Section: show, selectClass: '',
      Td: ({ children }) => h('div', null, children), Notice: ({ children }) => h('p', { role: 'alert' }, children),
    },
    '@/features/platform/lib/forms': {
      DrawerForm: ({ title, children }) => h('form', { title }, children),
      Field: ({ label, children }) => h('label', null, label, children),
    },
  }
  function load(name) {
    const file = ['.ts', '.tsx'].map(ext => path.join(ROOT, name + ext)).find(fs.existsSync)
    assert.ok(file, `no source for ${name}`)
    if (loaded.has(file)) return loaded.get(file)
    const exported = {}
    loaded.set(file, exported)
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file,
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    })
    Function('exports', 'require', outputText)(exported, id => {
      if (Object.hasOwn(ports, id)) return ports[id]
      if (id === 'react' || id === 'react/jsx-runtime') return require(id)
      return load(id.startsWith('@/') ? id.slice(2) : path.relative(ROOT, path.resolve(path.dirname(file), id)))
    })
    return exported
  }
  return {
    sent, refreshed,
    book: values => { const form = new FormData(); for (const [key, value] of Object.entries(values)) form.set(key, value); return load('features/platform/assessments/actions/assessments').bookAssessmentAction(form) },
    async open() {
      const html = renderToStaticMarkup(await load('features/platform/assessments/screens/AssessmentsPage').default())
      const select = name => html.match(new RegExp(`<select id="${name}"([^>]*)>(.*?)</select>`))
      return {
        html, alerts: [...html.matchAll(/role="alert">([^<]*)/g)].map(match => match[1]),
        canBook: html.includes('title="Book assessment or parent meeting"'),
        choices: name => [...select(name)[2].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)/g)].map(match => match.slice(1)),
        required: name => /required/.test(select(name)[1]),
      }
    },
  }
}
const quiet = t => t.mock.method(console, 'error', () => {})

test('staff can choose a published programme and book it', async () => {
  const desk = app()
  const page = await desk.open()
  assert.deepEqual(page.choices('programId'), [['maths', 'Maths']])
  const result = await desk.book({ student: page.choices('student')[0][0], programId: page.choices('programId')[0][0], tutorId: page.choices('tutorId')[0][0], locationId: page.choices('locationId')[0][0], startsAt: '2032-03-05T16:00:00Z', mode: 'in_centre', kind: 'initial', idempotencyKey: 'booking-key' })
  assert.equal(result.success, true)
  assert.equal(desk.sent.length, 1)
  const { programId, studentId, familyId, tutorId, locationId, startsAt } = desk.sent[0]
  assert.deepEqual({ programId, studentId, familyId, tutorId, locationId, startsAt }, { programId: 'maths', studentId: 'sam', familyId: 'lee', tutorId: 'ana', locationId: 'centre', startsAt: '2032-03-05T16:00:00.000Z' })
  assert.deepEqual(desk.refreshed, ['/dashboard/platform/assessments'])
})

test('with no published programme the form says so and cannot be sent blank', async () => {
  const page = await app({ rows: { programs: [ROWS.programs[0]] } }).open()
  assert.deepEqual(page.choices('programId'), [['', 'None available']])
  assert.equal(page.required('programId'), true)
  assert.equal(page.required('tutorId'), true)
  assert.equal(page.required('locationId'), false, 'online assessments need no centre')
})

for (const list of ['students', 'programs', 'tutors', 'locations']) {
  test(`appointments stay usable when ${list} fail to load`, async t => {
    quiet(t)
    const page = await app({ failed: [list] }).open()
    assert.match(page.html, /Sam Lee/)
    assert.match(page.html, /title="Start"/)
    assert.equal(page.canBook, false)
    assert.deepEqual(page.alerts, ['Booking choices could not be loaded. Reload the page to book.'])
  })
}

test('a failed appointment list is an error, not an empty day, and booking still works', async t => {
  quiet(t)
  const page = await app({ failed: ['assessments'] }).open()
  assert.deepEqual(page.alerts, ['Appointments could not be loaded. Reload the page.'])
  assert.doesNotMatch(page.html, /No assessments yet/)
  assert.equal(page.canBook, true)
})

test('only active assessors and centres are offered, and an empty list is still reported as empty', async () => {
  const page = await app({ rows: { assessments: [] } }).open()
  assert.deepEqual(page.choices('tutorId'), [['ana', 'Ana']])
  assert.deepEqual(page.choices('locationId'), [['centre', 'Centre']])
  assert.match(page.html, /No assessments yet/)
  assert.deepEqual(page.alerts, [])
})

test('a full outage shows one error, and a refused booking shows its reason', async t => {
  quiet(t)
  const page = await app({ down: true }).open()
  assert.equal(page.alerts.length, 1)
  assert.equal(page.canBook, false)
  const desk = app({ refusal: 'That time has passed.' })
  assert.deepEqual(await desk.book({ startsAt: '2032-03-05T16:00:00Z', student: 'sam:lee', programId: 'maths', tutorId: 'ana', mode: 'online' }), { success: false, error: 'That time has passed.' })
  assert.deepEqual(desk.refreshed, [])
})
