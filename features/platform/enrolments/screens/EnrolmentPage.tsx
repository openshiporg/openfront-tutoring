import Link from 'next/link'
import { PageContainer } from '@/features/dashboard/components/PageContainer'
import { DataTable, Empty, Notice, PageHeader, PillLink, Readouts, Section, StatusCell, Td, Track } from '@/features/platform/lib/ui'
import { dateOnly, dateTime, label, toneFor } from '@/features/platform/families/lib/format'
import { getEnrolment } from '../actions/enrolments'
import { EnrolmentLifecycle } from '../components/EnrolmentForms'
export default async function EnrolmentPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const r=await getEnrolment(id);const e=r.ok?r.data.enrollment:null
 const crumbs=[{type:'link' as const,label:'Dashboard',href:'/dashboard'},{type:'link' as const,label:'Enrolments',href:'/dashboard/platform/enrolments'},{type:'page' as const,label:'Enrolment'}]
 if(!r.ok||!e)return <PageContainer title="Enrolment" breadcrumbs={crumbs} header={<PageHeader title="Enrolment"/>}><Notice tone="alert">{r.ok?'Enrolment not found.':r.error}</Notice></PageContainer>
 return <PageContainer title="Enrolment" breadcrumbs={crumbs} header={<PageHeader title={`${e.student?.firstName??''} ${e.student?.lastName??''}`} meta={e.program?.name} tone={toneFor(e.status)} actions={e.membership&&!['ended','cancelled'].includes(e.status)?<Track><EnrolmentLifecycle membershipId={e.membership.id}/></Track>:null}/>}><div className="grid gap-6 px-4 pb-10 md:px-6">
 <Readouts items={[{label:'Status',value:label(e.status)},{label:'Funding',value:label(e.fundingType)},{label:'Tutor',value:e.tutor?.displayName??'Not matched'},{label:'Start',value:dateOnly(e.startDate)},{label:'End',value:dateOnly(e.endDate)}]}/>
 <Track><PillLink href={`/dashboard/platform/families/${e.family?.id}?tab=billing`}>Family billing and invoice</PillLink><PillLink href={`/dashboard/platform/students/${e.student?.id}`}>Student and learning plan</PillLink><PillLink href="/dashboard/platform/matching">Tutor matching</PillLink><PillLink href="/dashboard/platform/schedule">Schedule</PillLink></Track>
 {e.status==='pending_payment'?<Notice>Awaiting payment. Open family billing to collect the invoice; confirmation activates funding and matching.</Notice>:null}
 {e.endReason?<Notice>{e.endReason}</Notice>:null}
 <Section title="Arrangement"><dl className="grid grid-cols-[9rem_1fr] gap-2 text-sm"><dt>Delivery</dt><dd>{label(e.mode)}</dd><dt>Centre</dt><dd>{e.location?.name??'No centre'}</dd><dt>Home address</dt><dd>{e.homeAddress||'—'}</dd><dt>Preferred times</dt><dd className="whitespace-pre-wrap">{typeof e.preferredTimes==='string'?e.preferredTimes:e.preferredTimes?.note||'—'}</dd><dt>Learning plan</dt><dd>{e.plan?.summary||'No plan linked'}</dd></dl></Section>
 <Section title="Bookings" count={e.bookings.length}>{e.bookings.length?<DataTable label="Enrolment bookings" head={[{label:'Session'},{label:'Time'},{label:'Status'}]}>{e.bookings.map((b:any)=><tr key={b.id}><Td><Link href={`/dashboard/platform/schedule/${b.session?.id}`}>{b.session?.program?.name??'Session'}</Link></Td><Td>{dateTime(b.startsAt,e.location?.timezone??'UTC')}</Td><Td><StatusCell tone={toneFor(b.status)}>{label(b.status)}</StatusCell></Td></tr>)}</DataTable>:<Empty>No bookings yet.</Empty>}</Section>
 </div></PageContainer>
}
