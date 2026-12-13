'use server'

import { revalidatePath } from 'next/cache'
import { gql, command, key, s } from '@/features/platform/families/lib/gql'

export async function loadSchedule(input: { from: string; location: string; tutor: string; status: string }) {
  const start = new Date(`${input.from}T00:00:00Z`)
  const end = new Date(start.getTime() + 7 * 86400000)
  const where: any = { startsAt: { gte: start.toISOString(), lt: end.toISOString() } }
  if (input.location) where.location = { id: { equals: input.location } }
  if (input.tutor) where.tutor = { id: { equals: input.tutor } }
  if (input.status) where.status = { equals: input.status }
  return gql<any>(`query($where: SessionWhereInput!) {
    sessions(where:$where,orderBy:[{startsAt:asc}],take:250) {
      id startsAt endsAt status mode capacity bookedCount program{id name} tutor{id displayName}
      room{id name} location{id name timezone}
    }
    locations(orderBy:[{name:asc}]){id name timezone}
    tutors(where:{status:{equals:"active"}},orderBy:[{displayName:asc}],take:200){id displayName}
    programs(where:{status:{equals:"published"}},orderBy:[{name:asc}],take:100){id name sessionMinutes maxStudentsPerSession}
    rooms(where:{status:{equals:"active"}},orderBy:[{name:asc}],take:200){id name capacity location{id}}
    subjects(orderBy:[{name:asc}],take:100){id name}
    sessionSeriesList(where:{status:{equals:"active"}},orderBy:[{createdAt:desc}],take:100){id weekday startMinute generatedThrough mode program{name} tutor{displayName} location{name timezone}}
  }`, { where })
}

export async function loadSession(id: string) {
  return gql<any>(`query($id:ID!){
    session(where:{id:$id}){id startsAt endsAt status mode capacity bookedCount cancelReason meetingUrl
      program{id name} tutor{id displayName} room{name} location{id name timezone}
      bookings(orderBy:[{createdAt:asc}],take:200){id status student{id firstName lastName} family{id name}}
      waitlist(where:{status:{equals:"waiting"}},orderBy:[{createdAt:asc}],take:200){id createdAt student{firstName lastName}}
    }
    students(where:{status:{in:["prospect","active","paused"]}},orderBy:[{firstName:asc}],take:300){id firstName lastName family{name}}
    tutors(where:{status:{equals:"active"}},orderBy:[{displayName:asc}],take:200){id displayName}
  }`, { id })
}

async function run(field: string, query: string, variables: Record<string, unknown>, id?: string) {
  const r = await command(query, variables, field)
  if (r.success) {
    revalidatePath('/dashboard/platform/schedule')
    if (id) revalidatePath(`/dashboard/platform/schedule/${id}`)
  }
  return r
}
export async function createSeriesAction(form: FormData) {
  const [hour, minute] = s(form, 'time').split(':').map(Number)
  const data: Record<string, unknown> = { programId:s(form,'programId'), mode:s(form,'mode'), weekday:Number(s(form,'weekday')), startMinute:hour*60+minute,
    startDate:s(form,'startDate'), weeks:Number(s(form,'weeks')||4) }
  for (const k of ['locationId','roomId','tutorId','subjectId','endDate','meetingUrl']) if(s(form,k)) data[k]=s(form,k)
  for (const k of ['minutes','capacity']) if(s(form,k)) data[k]=Number(s(form,k))
  return run('createSessionSeries',`mutation($d:JSON!,$k:String){createSessionSeries(data:$d,idempotencyKey:$k){success error id data}}`,{d:data,k:key(form)})
}
export async function generateAction(form: FormData) {
  return run('ensureSessionsGenerated',`mutation($s:ID,$w:Int,$k:String){ensureSessionsGenerated(seriesId:$s,weeks:$w,idempotencyKey:$k){success error data}}`,{s:s(form,'seriesId')||null,w:Number(s(form,'weeks')||4),k:key(form)})
}
export async function cancelSessionAction(form: FormData) {
  const id=s(form,'sessionId')
  return run('cancelSession',`mutation($id:ID!,$r:String!,$n:String,$k:String){cancelSession(sessionId:$id,reason:$r,note:$n,idempotencyKey:$k){success error id data}}`,{id,r:s(form,'reason'),n:s(form,'note'),k:key(form)},id)
}
export async function coverAction(form: FormData) {
  const id=s(form,'sessionId')
  return run('markSessionNeedsCover',`mutation($id:ID!,$k:String){markSessionNeedsCover(sessionId:$id,idempotencyKey:$k){success error id}}`,{id,k:key(form)},id)
}
export async function substituteAction(form: FormData) {
  const id=s(form,'sessionId')
  return run('assignSubstitute',`mutation($id:ID!,$t:ID!,$k:String){assignSubstitute(sessionId:$id,tutorId:$t,idempotencyKey:$k){success error id}}`,{id,t:s(form,'tutorId'),k:key(form)},id)
}
export async function bookStudentAction(form: FormData) {
  const id=s(form,'sessionId')
  return run('staffBookSession',`mutation($id:ID!,$s:ID!,$w:String,$k:String){staffBookSession(sessionId:$id,studentId:$s,whenFull:$w,idempotencyKey:$k){success error id data}}`,{id,s:s(form,'studentId'),w:s(form,'whenFull'),k:key(form)},id)
}
export async function leaveWaitlistAction(form: FormData) {
  return run('leaveWaitlist',`mutation($id:ID!,$k:String){leaveWaitlist(waitlistEntryId:$id,idempotencyKey:$k){success error id}}`,{id:s(form,'waitlistEntryId'),k:key(form)},s(form,'sessionId'))
}
export async function cancelBookingAction(form: FormData) {
  return run('cancelBooking',`mutation($id:ID!,$e:Boolean,$r:String,$k:String){cancelBooking(bookingId:$id,excused:$e,reason:$r,idempotencyKey:$k){success error id data}}`,{id:s(form,'bookingId'),e:form.get('excused')==='on',r:s(form,'reason'),k:key(form)},s(form,'sessionId'))
}
