import Link from 'next/link'
import { PageContainer } from '@/features/dashboard/components/PageContainer'
import { DataTable, Empty, Notice, PageHeader, PillLink, Section, StatusCell, Td, Track, selectClass } from '@/features/platform/lib/ui'
import { dateTime, label, toneFor } from '@/features/platform/families/lib/format'
import { loadSchedule } from '../actions/schedule'
import { CreateSeries, Generate } from '../components/ScheduleForms'

export default async function SchedulePage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams
 const from=q.from&&/^\d{4}-\d{2}-\d{2}$/.test(q.from)&&!Number.isNaN(Date.parse(q.from))?q.from:new Date().toISOString().slice(0,10)
 const input={from,location:q.location??'',tutor:q.tutor??'',status:q.status??''}
 const r=await loadSchedule(input)
 const crumbs=[{type:'link' as const,label:'Dashboard',href:'/dashboard'},{type:'page' as const,label:'Schedule'}]
 if(!r.ok)return <PageContainer title="Schedule" header={<PageHeader title="Schedule"/>} breadcrumbs={crumbs}><Notice tone="alert">{r.error}</Notice></PageContainer>
 const d=r.data
 const group=q.group==='tutor'?'tutor':'room'
 const shift=(days:number)=>{const p=new URLSearchParams(Object.entries({...q,from:new Date(Date.parse(from)+days*86400000).toISOString().slice(0,10)}).filter((e):e is [string,string]=>typeof e[1]==='string'));return `?${p}`}
 const groups:Record<string,any[]>={}
 for(const session of d.sessions){const name=group==='tutor'?session.tutor?.displayName:session.room?.name??(session.mode==='online'?'Online':'No room');(groups[name??'Unassigned']??=[]).push(session)}
 return <PageContainer title="Schedule" header={<PageHeader title="Schedule" meta="Seven-day board. Each session shows its centre’s local time." actions={<Track><Generate series={d.sessionSeriesList}/><CreateSeries programs={d.programs} tutors={d.tutors} rooms={d.rooms} locations={d.locations} subjects={d.subjects}/></Track>}/>} breadcrumbs={crumbs}>
 <div className="grid gap-6 px-4 pb-10 md:px-6">
 <form className="flex flex-wrap items-end gap-3">
 <label className="grid gap-1 text-sm">Week beginning<input type="date" name="from" defaultValue={from} className={selectClass}/></label>
 <label className="grid gap-1 text-sm">Centre<select name="location" defaultValue={input.location} className={selectClass}><option value="">All accessible centres</option>{d.locations.map((l:any)=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
 <label className="grid gap-1 text-sm">Tutor<select name="tutor" defaultValue={input.tutor} className={selectClass}><option value="">All tutors</option>{d.tutors.map((t:any)=><option key={t.id} value={t.id}>{t.displayName}</option>)}</select></label>
 <label className="grid gap-1 text-sm">Status<select name="status" defaultValue={input.status} className={selectClass}><option value="">All</option>{['scheduled','needs_cover','in_progress','completed','cancelled'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
 <label className="grid gap-1 text-sm">Group by<select name="group" defaultValue={group} className={selectClass}><option value="room">Room</option><option value="tutor">Tutor</option></select></label><button className={selectClass}>Apply</button>
 </form>
 <Track><PillLink href={shift(-7)}>Previous week</PillLink><PillLink href={shift(7)}>Next week</PillLink><PillLink href="/dashboard/platform/schedule?status=needs_cover">Needs-cover queue</PillLink><PillLink href="/dashboard/platform/locations">Hours and closures</PillLink></Track>
 {d.sessions.length===250?<Notice>Showing the first 250 sessions. Filter by centre or tutor to narrow this week.</Notice>:null}
 {Object.keys(groups).length?Object.entries(groups).map(([name,sessions])=><Section key={name} title={name} count={sessions.length}><DataTable label={`${name} sessions`} head={[{label:'Time'},{label:'Programme'},{label:group==='room'?'Tutor':'Room'},{label:'Places'},{label:'Status'}]}>{sessions.map(s=><tr key={s.id}><Td><Link className="font-medium hover:underline" href={`/dashboard/platform/schedule/${s.id}`}>{dateTime(s.startsAt,s.location?.timezone??'UTC')}</Link><span className="block text-xs text-muted-foreground">{s.location?.name??label(s.mode)}</span></Td><Td>{s.program?.name}</Td><Td>{group==='room'?s.tutor?.displayName:s.room?.name??'—'}</Td><Td>{s.bookedCount} / {s.capacity}</Td><Td><StatusCell tone={toneFor(s.status)}>{label(s.status)}</StatusCell></Td></tr>)}</DataTable></Section>):<Empty>No sessions in this week. Create a series or generate the next weeks.</Empty>}
 <Section title="Active series" count={d.sessionSeriesList.length}><DataTable label="Active series" head={[{label:'Programme'},{label:'Tutor'},{label:'Weekly time'},{label:'Generated through'}]}>{d.sessionSeriesList.map((s:any)=><tr key={s.id}><Td>{s.program?.name}</Td><Td>{s.tutor?.displayName??'Unassigned'}</Td><Td>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.weekday]} {String(Math.floor(s.startMinute/60)).padStart(2,'0')}:{String(s.startMinute%60).padStart(2,'0')} · {s.location?.timezone??'UTC'}</Td><Td>{s.generatedThrough?dateTime(s.generatedThrough,s.location?.timezone??'UTC'):'Not generated'}</Td></tr>)}</DataTable></Section>
 </div></PageContainer>
}
