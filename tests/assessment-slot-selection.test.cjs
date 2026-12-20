// Public time lookup and selection only. No server actions or records.
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const jsx = (type, props) => ({ type, props })
function load(file, ports) {
  const result = ts.transpileModule(fs.readFileSync('features/storefront/' + file, 'utf8'), {
    fileName:file, reportDiagnostics:true,
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  })
  assert.deepEqual(result.diagnostics, [])
  const out = {}
  Function('exports','require',result.outputText)(out, name => {
    if (name === 'react/jsx-runtime') return {jsx,jsxs:jsx,Fragment:'fragment'}
    assert.ok(Object.hasOwn(ports,name),name);return ports[name]
  })
  return out
}
const format = load('lib/format.ts',{})
const picker = load('components/SlotPicker.tsx',{'../lib/format':format})
function nodes(n) {
  if (Array.isArray(n)) return n.flatMap(nodes)
  if (!n?.props) return []
  return [n,...nodes(n.type === picker.SlotPicker ? n.type(n.props) : n.props.children)]
}
const instant = '2032-03-04T14:00:00.000Z'
const answer = id => ({value:{timezone:'UTC',slots:[{startsAt:instant,endsAt:'2032-03-04T15:00:00.000Z',tutorId:id,tutorName:id}]}})
const program = id => ({id,slug:id,name:id,deliveryModes:['online','in_centre'],locations:['A','B'].map(id=>({id,slug:id,name:id}))})
function fixture() {
  const state=[],effects=[],jobs=[]
  let cursor=0,dirty=false
  const props={programs:[program('a'),program('b')],initial:{program:'a',location:'A'},levels:[],students:[],viewer:null,currency:'USD'}
  const react={
    useState(initial){const i=cursor++;if(!(i in state))state[i]=initial
      return [state[i],value=>{const next=typeof value==='function'?value(state[i]):value;if(next!==state[i])dirty=true;state[i]=next}]},
    useMemo:fn=>fn(),useActionState:()=>[{},assert.fail,false],useTransition:()=>[false,fn=>{void fn().catch(()=>{})}],
    useEffect(fn,deps){const i=cursor++;const prior=state[i]
      if(!prior || deps.some((v,j)=>v!==prior.deps[j])) effects.push(()=>{prior?.cleanup?.();state[i]={deps,cleanup:fn()}})
    },
  }
  function lookup(...args){return new Promise((resolve,reject)=>jobs.push({args,resolve,reject}))}
  const {AssessmentForm}=load('components/AssessmentForm.tsx',{
    react,'next/link':{},'./icons':{},'./SlotPicker':picker,'../lib/format':format,
    '../lib/actions':{bookAssessmentAction:assert.fail,loadAssessmentSlots:lookup},
  })
  function view(flush=true){
    cursor=0;dirty=false;const all=nodes(AssessmentForm(props))
    if(flush){effects.splice(0).forEach(fn=>fn());if(dirty)return view()}
    const inputs=all.filter(n=>n.type==='input').map(n=>n.props)
    return {
      pick:(name,value)=>inputs.find(p=>p.name===name && p.value===value).onChange(),
      slot:inputs.find(p=>p.name==='slot')?.value,
      hidden:['startsAt','tutorId'].map(name=>inputs.find(p=>p.name===name).value),
      disabled:all.find(n=>n.props.type==='submit').props.disabled,
      later:()=>all.find(n=>n.props.children==='Later times').props.onClick(),
      error:all.find(n=>n.props.role==='alert')?.props.children,
      loading:all.some(n=>n.props.role==='status'),
      empty:all.some(n=>n.props.className==='bp-empty'),
    }
  }
  view()
  return {jobs,view,props,async finish(i,value){if(value instanceof Error)jobs[i].reject(value);else jobs[i].resolve(value);await Promise.resolve();await Promise.resolve()}}
}
for(const [name,old] of [['success',answer('old')],['refusal',{error:'stale error'}],['empty',{value:{slots:[]}}]]) {
  test('late '+name+' from centre A cannot replace centre B',async()=>{
    const f=fixture();f.view().pick('where','in_centre:B');f.view()
    assert.deepEqual(f.jobs.map(j=>j.args[2]),['A','B'])
    await f.finish(1,answer('new'));await f.finish(0,old)
    const current=f.view();assert.equal(current.error,undefined);assert.equal(current.slot,instant+'|new')
  })
}
test('A to B to A rejects the original A result',async()=>{
  const f=fixture();f.view().pick('where','in_centre:B');f.view().pick('where','in_centre:A');f.view()
  await f.finish(2,answer('current'));await f.finish(1,answer('other'));await f.finish(0,answer('old'))
  assert.equal(f.view().slot,instant+'|current')
})
for(const change of ['where','program','week']) test(change+' hides previous hidden fields even before effects run',async()=>{
  const f=fixture();await f.finish(0,answer('old'));f.view().pick('slot',instant+'|old')
  const initial=f.view();assert.deepEqual(initial.hidden,[instant,'old']);assert.equal(initial.disabled,false)
  if(change==='week')initial.later();else initial.pick(change,change==='where'?'online:':'b')
  const transition=f.view(false);assert.deepEqual(transition.hidden,['','']);assert.equal(transition.disabled,true);assert.equal(transition.slot,undefined)
})
test('old slots do not return while a different mode is loading',async()=>{
  const f=fixture();f.view().pick('where','online:');f.view();await f.finish(0,answer('late'))
  assert.equal(f.view().slot,undefined);assert.deepEqual(f.jobs[1].args.slice(0,3),['a','online',null])
  await f.finish(1,answer('online'));assert.equal(f.view().slot,instant+'|online')
})
test('rejected transport and missing list do not look like verified empty availability',async()=>{
  for(const value of [Error('offline'),{value:{}}]){
    const f=fixture();await f.finish(0,value);const v=f.view()
    assert.equal(v.error,'Times could not load.');assert.equal(v.disabled,true);assert.equal(v.empty,false)
  }
})
test('confirmed empty list remains empty',async()=>{
  const f=fixture();await f.finish(0,{value:{slots:[],reason:'No times'}});const v=f.view()
  assert.equal(v.empty,true);assert.equal(v.error,undefined);assert.equal(v.disabled,true)
})
test('new week with same tutor still requires explicit choice',async()=>{
  const f=fixture();await f.finish(0,answer('one'));f.view().pick('slot',instant+'|one');f.view().later();f.view()
  assert.ok(Date.parse(f.jobs[1].args[3])-Date.parse(f.jobs[0].args[3])>=7*86400000)
  await f.finish(1,answer('one'));assert.deepEqual(f.view().hidden,['','']);assert.equal(f.view().disabled,true)
})
