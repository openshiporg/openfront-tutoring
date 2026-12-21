const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const missing = new Error('404');
const props = { params: Promise.resolve({ slug: 'lee' }), searchParams: Promise.resolve({}) };
function screens(response) {
  const modules = {
    react: { cache: fn => fn }, 'react/jsx-runtime': require('react/jsx-runtime'),
    'next/link': { default: 'a' }, 'next/navigation': { notFound() { throw missing; } },
    './client': { gql: async query => query.includes('storefrontBusiness') ? { data: { storefrontBusiness: null } } : response },
    '../components/states': { LoadError: 'load-error', Empty: 'empty', PageHead: 'header' },
    '../lib/format': { MODE_LABEL: {} },
  };
  function load(fileName) {
    const { outputText, diagnostics } = ts.transpileModule(require('node:fs').readFileSync(fileName, 'utf8'), {
      fileName, reportDiagnostics: true,
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    assert.deepEqual(diagnostics.map(d => d.code), []);
    const out = {};
    Function('exports', 'require', outputText)(out, key => modules[key] || {});
    return out;
  }
  modules['../lib/data'] = modules['@/features/storefront/lib/data'] = load('features/storefront/lib/data.ts');
  const pages = modules['@/features/storefront/screens/TutorsPages'] = load('features/storefront/screens/TutorsPages.tsx');
  return { ...pages, ...load('app/(storefront)/(main)/tutors/[slug]/page.tsx') };
}
const outage = { data: null, error: 'internal diagnostic' };
test('profile read failure is not a missing tutor', async () => {
  const html = JSON.stringify(await screens(outage).TutorPage(props));
  assert.match(html, /load-error/);
  assert.doesNotMatch(html, /internal diagnostic|assessment/);
});
test('metadata distinguishes a failed read from a missing tutor', async () => {
  assert.match((await screens(outage).generateMetadata(props)).title, /unavailable/i);
});
test('error with a null field and absent payload both show the error state', async () => {
  for (const result of [{ data: { storefrontTutor: null }, error: 'timeout' }, { data: {}, error: null }]) {
    assert.match(JSON.stringify(await screens(result).TutorPage(props)), /load-error/);
  }
});
test('explicit successful null preserves 404', async () => {
  const pages = screens({ data: { storefrontTutor: null }, error: null });
  await assert.rejects(pages.TutorPage(props), error => error === missing);
  assert.equal((await pages.generateMetadata(props)).title, 'Tutor not found');
});
test('incomplete or failed roster does not claim empty results or expose diagnostics', async () => {
  for (const response of [outage, { data: {} }, { data: { storefrontTutors: { tutors: [] } }, error: 'internal diagnostic' }]) {
    const tree = JSON.stringify(await screens(response).TutorsPage(props));
    assert.match(tree, /load-error/);
    assert.doesNotMatch(tree, /internal diagnostic|coming soon|No tutor matches/);
  }
});
test('confirmed empty roster keeps existing empty state', async () => {
  assert.match(JSON.stringify(await screens({ data: { storefrontTutors: { tutors: [] } } }).TutorsPage(props)), /coming soon/);
});
test('successful profile retains its name and metadata', async () => {
  const tutor = { displayName: 'Lee', headline: 'Math', programs: [], reviews: [], locations: [], subjects: [], deliveryModes: [] };
  const pages = screens({ data: { storefrontTutor: tutor } });
  assert.match(JSON.stringify(await pages.TutorPage(props)), /Lee/);
  assert.deepEqual(await pages.generateMetadata(props), { title: 'Lee', description: 'Math' });
});
