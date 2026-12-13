'use client'

import { Input } from '@/components/ui/input'
import { DrawerForm, Field } from '@/features/platform/lib/forms'
import { selectClass } from '@/features/platform/lib/ui'
import { bookStudentAction, cancelBookingAction, cancelSessionAction, coverAction, createSeriesAction, generateAction, leaveWaitlistAction, substituteAction } from '../actions/schedule'

type Choice={id:string;name?:string;displayName?:string}
function Select({id,name,rows,empty='Choose…',required=false}:{id:string;name:string;rows:Choice[];empty?:string;required?:boolean}){
  return <select id={id} name={name} className={selectClass} required={required} defaultValue=""><option value="">{empty}</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name??r.displayName}</option>)}</select>
}
export function CreateSeries({programs,tutors,rooms,locations,subjects}:{programs:Choice[];tutors:Choice[];rooms:any[];locations:Choice[];subjects:Choice[]}){
 return <DrawerForm trigger="Create series" title="Create a weekly series" description="Times are local to the selected centre; online and home series without a centre use UTC. Conflicts, availability and closures are checked when sessions are generated." action={createSeriesAction} submitLabel="Create series" triggerVariant="primary">
  <Field id="ss-p" label="Programme"><Select id="ss-p" name="programId" rows={programs} required/></Field>
  <Field id="ss-t" label="Tutor"><Select id="ss-t" name="tutorId" rows={tutors} required/></Field>
  <Field id="ss-l" label="Centre"><Select id="ss-l" name="locationId" rows={locations} empty="No centre (UTC)"/></Field>
  <Field id="ss-r" label="Room"><Select id="ss-r" name="roomId" rows={rooms.map(r=>({...r,name:`${r.name} · ${r.capacity} seats`}))} empty="No room"/></Field>
  <Field id="ss-sub" label="Subject"><Select id="ss-sub" name="subjectId" rows={subjects} empty="No subject"/></Field>
  <Field id="ss-m" label="Delivery"><select id="ss-m" name="mode" className={selectClass}><option value="in_centre">In centre</option><option value="online">Online</option><option value="in_home">At home</option></select></Field>
  <Field id="ss-d" label="Weekday"><select id="ss-d" name="weekday" defaultValue="1" className={selectClass}>{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=><option key={d} value={i}>{d}</option>)}</select></Field>
  <Field id="ss-time" label="Local start time"><Input id="ss-time" name="time" type="time" required/></Field>
  <Field id="ss-start" label="First date"><Input id="ss-start" name="startDate" type="date" required/></Field>
  <Field id="ss-end" label="Last date (optional)"><Input id="ss-end" name="endDate" type="date"/></Field>
  <Field id="ss-min" label="Minutes (programme default if empty)"><Input id="ss-min" name="minutes" type="number" min={15} max={600}/></Field>
  <Field id="ss-cap" label="Seats (programme default if empty)"><Input id="ss-cap" name="capacity" type="number" min={1} max={200}/></Field>
  <Field id="ss-w" label="Generate weeks ahead"><Input id="ss-w" name="weeks" type="number" min={1} max={26} defaultValue={4}/></Field>
  <Field id="ss-url" label="Online meeting URL"><Input id="ss-url" name="meetingUrl" type="url"/></Field>
 </DrawerForm>
}
export function Generate({series}:{series:any[]}){return <DrawerForm trigger="Generate sessions" title="Generate sessions" action={generateAction} submitLabel="Generate"><Field id="gen-s" label="Series" wide><Select id="gen-s" name="seriesId" rows={series.map(s=>({id:s.id,name:`${s.program?.name} · ${s.tutor?.displayName??'Unassigned'} · ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.weekday]} ${Math.floor(s.startMinute/60).toString().padStart(2,'0')}:${(s.startMinute%60).toString().padStart(2,'0')}`}))} empty="All accessible active series"/></Field><Field id="gen-w" label="Weeks ahead" wide><Input id="gen-w" name="weeks" type="number" min={1} max={26} defaultValue={4}/></Field></DrawerForm>}
export function SessionCommands({session,tutors,students}:{session:any;tutors:Choice[];students:any[]}){
 const id=session.id
 return <>
 <DrawerForm trigger="Book a student" title="Book a student" action={bookStudentAction} submitLabel="Book"><input type="hidden" name="sessionId" value={id}/><Field id="sb-st" label="Student" wide><Select id="sb-st" name="studentId" rows={students.map(s=>({id:s.id,name:`${s.firstName} ${s.lastName} · ${s.family?.name??''}`}))} required/></Field><Field id="sb-full" label="If full" wide><select id="sb-full" name="whenFull" className={selectClass}><option value="reject">Refuse the booking</option><option value="waitlist">Join the waitlist</option></select></Field></DrawerForm>
 {session.status==='scheduled'?<DrawerForm trigger="Needs cover" title="Mark as needing cover" action={coverAction} submitLabel="Mark needs cover"><input type="hidden" name="sessionId" value={id}/><p className="text-sm sm:col-span-2">This session will appear in the needs-cover queue until a substitute is assigned.</p></DrawerForm>:null}
 <DrawerForm trigger="Assign substitute" title="Assign substitute" action={substituteAction} submitLabel="Assign"><input type="hidden" name="sessionId" value={id}/><Field id="sub-t" label="Tutor" wide><Select id="sub-t" name="tutorId" rows={tutors.filter(t=>t.id!==session.tutor?.id)} required/></Field></DrawerForm>
 <DrawerForm trigger="Cancel session" title="Cancel session" description="Booked places are released, credits returned and accrued pay voided." action={cancelSessionAction} submitLabel="Cancel session"><input type="hidden" name="sessionId" value={id}/><Field id="cs-r" label="Reason" wide><select id="cs-r" name="reason" className={selectClass}><option value="tutor_absent">Tutor absent</option><option value="closure">Closure</option><option value="low_enrolment">Low enrolment</option><option value="other">Other</option></select></Field><Field id="cs-n" label="Note" wide><Input id="cs-n" name="note"/></Field></DrawerForm>
 </>
}
export function LeaveWaitlist({sessionId,id}:{sessionId:string;id:string}){return <DrawerForm trigger="Remove" title="Remove waitlist place" action={leaveWaitlistAction} submitLabel="Remove"><input type="hidden" name="sessionId" value={sessionId}/><input type="hidden" name="waitlistEntryId" value={id}/><p className="text-sm">Remove this student from the waiting list?</p></DrawerForm>}
export function CancelBooking({sessionId,id}:{sessionId:string;id:string}){return <DrawerForm trigger="Cancel booking" title="Cancel a booking" action={cancelBookingAction} submitLabel="Cancel booking"><input type="hidden" name="sessionId" value={sessionId}/><input type="hidden" name="bookingId" value={id}/><Field id={`cb-r-${id}`} label="Reason" wide><Input id={`cb-r-${id}`} name="reason" required/></Field><label className="text-sm sm:col-span-2"><input type="checkbox" name="excused"/> Excuse late cancellation and return credit</label></DrawerForm>}
