import Link from 'next/link'
import { PageContainer } from '@/features/dashboard/components/PageContainer'
import { DataTable, Empty, Notice, PageHeader, Readouts, Section, StatusCell, Td, Track } from '@/features/platform/lib/ui'
import { dateTime, label, toneFor } from '@/features/platform/families/lib/format'
import { loadSession } from '../actions/schedule'
import { CancelBooking, LeaveWaitlist, SessionCommands } from '../components/ScheduleForms'

export default async function SessionPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const r=await loadSession(id);const s=r.ok?r.data.session:null
 const crumbs=[{type:'link' as const,label:'Dashboard',href:'/dashboard'},{type:'link' as const,label:'Schedule',href:'/dashboard/platform/schedule'},{type:'page' as const,label:'Session'}]
 if(!r.ok||!s)return <PageContainer title="Session" header={<PageHeader title="Session"/>} breadcrumbs={crumbs}><Notice tone="alert">{r.ok?'Session not found.':r.error}</Notice></PageContainer>
 const zone=s.location?.timezone??'UTC'
 return <PageContainer title={s.program?.name??'Session'} header={<PageHeader title={s.program?.name??'Session'} meta={`${dateTime(s.startsAt,zone)} · ${s.location?.name??label(s.mode)}`} tone={toneFor(s.status)}/>} breadcrumbs={crumbs}>
 <div className="grid gap-6 px-4 pb-10 md:px-6">
 <Readouts items={[{label:'Status',value:label(s.status)},{label:'Tutor',value:s.tutor?.displayName??'Unassigned'},{label:'Room',value:s.room?.name??'—'},{label:'Places',value:`${s.bookedCount} / ${s.capacity}`},{label:'Ends',value:dateTime(s.endsAt,zone)}]}/>
 {s.cancelReason?<Notice>{s.cancelReason}</Notice>:null}
 {['scheduled','needs_cover'].includes(s.status)?<Track wrap><SessionCommands session={s} tutors={r.ok?r.data.tutors:[]} students={r.ok?r.data.students:[]}/></Track>:null}
 <Section title="Students" count={s.bookings.length}>{s.bookings.length?<DataTable label="Session bookings" head={[{label:'Student'},{label:'Family'},{label:'Status'},{label:'Actions'}]}>{s.bookings.map((b:any)=><tr key={b.id}><Td><Link href={`/dashboard/platform/students/${b.student?.id}`}>{b.student?.firstName} {b.student?.lastName}</Link></Td><Td><Link href={`/dashboard/platform/families/${b.family?.id}`}>{b.family?.name}</Link></Td><Td><StatusCell tone={toneFor(b.status)}>{label(b.status)}</StatusCell></Td><Td>{b.status==='booked'?<CancelBooking id={b.id} sessionId={s.id}/>:null}</Td></tr>)}</DataTable>:<Empty>No students booked.</Empty>}</Section>
 <Section title="Waitlist" count={s.waitlist.length}>{s.waitlist.length?<DataTable label="Session waitlist" head={[{label:'Student'},{label:'Joined'},{label:'Actions'}]}>{s.waitlist.map((w:any)=><tr key={w.id}><Td>{w.student?.firstName} {w.student?.lastName}</Td><Td>{dateTime(w.createdAt,zone)}</Td><Td><LeaveWaitlist id={w.id} sessionId={s.id}/></Td></tr>)}</DataTable>:<Empty>No students waiting.</Empty>}</Section>
 </div></PageContainer>
}
