// Matching: staff can tell which student the ranked tutors and the offer are for, using only what the queue already shows.
// The real page, offer form, action, GraphQL reader and UI kit, answered from the real schema. Stand-ins: sign-in, rows, page frame,
// sheet and router. No offer is sent, and there is no database or network.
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
const pass = ({ children }) => h(React.Fragment, null, children)
const waiting = (id, firstName, lastName, over = {}) => ({ id, status: 'pending_match', mode: 'in_centre', student: { firstName, lastName }, program: { name: 'Maths' }, location: { name: 'North' }, offers: [], ...over })
const LEE = waiting('lee', 'Sam', 'Lee'), PATEL = waiting('patel', 'Sam', 'Patel')

function matching(enrollments, { down = false, denied = false, off = [] } = {}) {
  const state = { down }
  const loaded = new Map()
  const answer = async (_url, { body }) => {
    if (state.down) throw new Error('offline')
    const { query: source, variables: variableValues } = JSON.parse(body)
    assert.doesNotMatch(source, /^\s*mutation/)
    const result = await graphql({ schema, source, variableValues, rootValue: {
      enrollments,
      matchingCandidates: ({ enrollmentId }) => {
        const e = [...enrollments, ...off].find(row => row.id === enrollmentId)
        return denied || !e ? null : {
          enrollment: { id: e.id, studentFirstName: e.student.firstName, programName: e.program.name, area: 'Leeds LS1' },
          candidates: [{ tutorId: 'ana', name: 'Ana', reasons: ['Free'], fits: [], payRate: 3000 }],
        }
      },
    } })
    return { json: async () => JSON.parse(JSON.stringify(result)) }
  }
  const ports = {
    'next/link': { __esModule: true, default: ({ href, children }) => h('a', { href }, children) },
    'next/cache': { revalidatePath() {} }, 'next/navigation': { useRouter: () => ({ refresh() {} }) },
    '@/features/dashboard/lib/cookies': { getAuthHeaders: async () => ({}) },
    '@/features/dashboard/lib/getBaseUrl': { getServerGraphQLTarget: async () => ({ endpoint: 'local', fetch: answer }) },
    '@/features/dashboard/components/PageContainer': { PageContainer: pass },
    '@/components/ui/input': { Input: 'input' }, '@/components/ui/label': { Label: 'label' },
    '@/components/ui/sheet': { Sheet: pass, SheetContent: ({ children }) => h('aside', null, children), SheetHeader: pass, SheetTitle: pass, SheetDescription: pass },
    '@/lib/utils': { cn: (...names) => names.filter(name => typeof name === 'string').join(' ') },
  }
  function load(name) {
    const file = ['.ts', '.tsx'].map(ext => path.join(ROOT, name + ext)).find(fs.existsSync)
    assert.ok(file, `no source for ${name}`)
    if (loaded.has(file)) return loaded.get(file)
    const exported = {}
    loaded.set(file, exported)
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    })
    Function('exports', 'require', outputText)(exported, id => {
      if (Object.hasOwn(ports, id)) return ports[id]
      if (id === 'react' || id === 'react/jsx-runtime') return require(id)
      return load(id.startsWith('@/') ? id.slice(2) : path.relative(ROOT, path.resolve(path.dirname(file), id)))
    })
    return exported
  }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return {
    state,
    async open(enrollment) {
      const html = renderToStaticMarkup(await load('features/platform/matching/screens/MatchingPage').default({ searchParams: Promise.resolve(enrollment ? { enrollment } : {}) }))
      const table = html.match(/<table[^>]*aria-label="Matching queue">[\s\S]*?<\/table>/)?.[0] ?? ''
      const rows = [...table.matchAll(/<tr([^>]*)>(<td[\s\S]*?)<\/tr>/g)].map(([, attributes, body]) => ({ current: /aria-current="true"/.test(attributes), text: text(body), href: body.match(/href="[^"]*enrollment=([^"]*)"/)?.[1] }))
      const panel = html.split('Ranked tutors').slice(1).join('')
      return {
        html, rows, marked: rows.filter(row => row.current).map(row => row.href),
        student: text(panel.match(/<p class="mb-3 text-sm">([\s\S]*?)<\/p>/)?.[1] ?? ''),
        offer: text(panel.match(/<aside>([\s\S]*?)<form/)?.[1] ?? ''), target: panel.match(/name="enrollmentId" value="([^"]*)"/)?.[1],
      }
    },
  }
}

test('two Sams waiting for the same programme: the row, the panel and the offer all name the chosen one', async () => {
  const app = matching([LEE, PATEL])
  for (const [id, name, other] of [['lee', 'Sam Lee', 'Sam Patel'], ['patel', 'Sam Patel', 'Sam Lee']]) {
    const page = await app.open((await app.open()).rows.find(row => row.text.includes(name)).href)
    assert.deepEqual(page.marked, [id])
    assert.match(page.student, new RegExp(`^${name} · Maths · North · .+ · Leeds LS1$`))
    assert.match(page.offer, new RegExp(`For ${name} · Maths · North`))
    assert.ok(!page.student.includes(other) && !page.offer.includes(other))
    assert.equal(page.target, id, 'the offer still goes to the chosen enrolment')
  }
})

test('one student waiting twice is told apart by programme, centre or mode', async () => {
  const app = matching([LEE, waiting('english', 'Sam', 'Lee', { program: { name: 'English' } }), waiting('south', 'Sam', 'Lee', { location: { name: 'South' } }), waiting('online', 'Sam', 'Lee', { mode: 'online' })])
  const seen = []
  for (const id of ['lee', 'english', 'south', 'online']) seen.push((await app.open(id)).student)
  assert.equal(new Set(seen).size, 4)
  assert.doesNotMatch(seen.join(), /in the queue/)
})

test('rows that read exactly the same carry their place in the queue, in the row, the panel and the offer', async () => {
  const app = matching([PATEL, LEE, waiting('twin', 'sam', 'LEE')])
  const page = await app.open('twin')
  assert.deepEqual(page.rows.map(row => row.text.match(/No\. \d in the queue/)?.[0]), [undefined, 'No. 2 in the queue', 'No. 3 in the queue'])
  assert.deepEqual(page.marked, ['twin'])
  assert.match(page.student, /No\. 3 in the queue/)
  assert.match(page.offer, /No\. 3 in the queue/)
})

test('missing details leave no gaps or "undefined"', async () => {
  const page = await matching([waiting('one', 'Ada', null, { location: null, mode: null })]).open('one')
  assert.equal(page.student, 'Ada · Maths · Leeds LS1')
  assert.doesNotMatch(page.offer, /undefined|null|· ·|—/)
})

test('an enrolment that has left the queue says so and marks no other row', async () => {
  const page = await matching([LEE], { off: [PATEL] }).open('patel')
  assert.deepEqual(page.marked, [])
  assert.match(page.student, /^Sam · Maths · Leeds LS1 ?\. This enrolment is not in the queue above\.$/)
  assert.match(page.offer, /For Sam · Maths\. /)
})

test('a failed read names nobody, and reloading brings the same student back', async () => {
  const app = matching([LEE, PATEL], { down: true })
  const failed = await app.open('patel')
  assert.match(failed.html, /role="alert"[^>]*>This could not be loaded/)
  assert.doesNotMatch(failed.html, /Sam/)
  app.state.down = false
  assert.deepEqual((await app.open('patel')).marked, ['patel'])
})

test('normal: nothing chosen marks nothing, and a role without matching details still gets none', async () => {
  const open = await matching([LEE, PATEL]).open()
  assert.deepEqual(open.marked, [])
  assert.doesNotMatch(open.html, /Ranked tutors|in the queue/)
  assert.deepEqual(open.rows.map(row => row.href), ['lee', 'patel'])
  const denied = await matching([LEE], { denied: true }).open('lee')
  assert.match(denied.html, /No matching details available for your role/)
  assert.doesNotMatch(denied.html, /Send offer|Leeds/)
})
