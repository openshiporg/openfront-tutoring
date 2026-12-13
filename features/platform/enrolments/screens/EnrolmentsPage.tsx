import Link from 'next/link'
import { PageContainer } from '@/features/dashboard/components/PageContainer'
import { DataTable, Empty, Notice, PageHeader, StatusCell, Td, selectClass } from '@/features/platform/lib/ui'
import { label, toneFor } from '@/features/platform/families/lib/format'
import { listEnrolments } from '../actions/enrolments'
import { CreateEnrolment } from '../components/EnrolmentForms'
export default async function EnrolmentsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;const r=await listEnrolments(q.status??'',q.q??'');const d=r.ok?r.data:null
 return <PageContainer title="Enrolments" breadcrumbs={[{type:'link',label:'Dashboard',href:'/dashboard'},{type:'page',label:'Enrolments'}]} header={<PageHeader title="Enrolments" meta="Students, funding and tutor matching." actions={d?<CreateEnrolment families={d.families} programs={d.programs} locations={d.locations} series={d.sessionSeriesList}/>:null}/>}><div className="grid gap-4 px-4 pb-10 md:px-6">
 {!r.ok?<Notice tone="alert">{r.error}</Notice>:<>
 <form className="flex flex-wrap gap-3"><input name="q" aria-label="Search enrolments" defaultValue={q.q} placeholder="Student or family" className={selectClass}/><select name="status" aria-label="Status" className={selectClass} defaultValue={q.status??''}><option value="">All statuses</option>{['pending_payment','pending_match','matched','active','paused','ended','cancelled'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select><button className={selectClass}>Search</button></form>
 {d.enrollments.length===100?<Notice>First 100 enrolments shown. Use search or status to narrow the list.</Notice>:null}
 {d.enrollments.length?<DataTable label="Enrolments" head={[{label:'Student'},{label:'Programme'},{label:'Centre / mode'},{label:'Funding'},{label:'Tutor'},{label:'Status'}]}>{d.enrollments.map((e:any)=><tr key={e.id}><Td><Link className="font-medium hover:underline" href={`/dashboard/platform/enrolments/${e.id}`}>{e.student?.firstName} {e.student?.lastName}</Link><span className="block text-xs text-muted-foreground">{e.family?.name}</span></Td><Td>{e.program?.name}</Td><Td>{e.location?.name??label(e.mode)}</Td><Td>{label(e.fundingType)}</Td><Td>{e.tutor?.displayName??'Not matched'}</Td><Td><StatusCell tone={toneFor(e.status)}>{label(e.status)}</StatusCell></Td></tr>)}</DataTable>:<Empty>No enrolments match.</Empty>}
 </>}
 </div></PageContainer>
}
