'use server'
import { revalidatePath } from 'next/cache'
import { gql, command, key, s } from '@/features/platform/families/lib/gql'

export async function listEnrolments(status:string,q:string){
 const where:any={}
 if(status)where.status={equals:status}
 if(q)where.OR=[{student:{firstName:{contains:q,mode:'insensitive'}}},{student:{lastName:{contains:q,mode:'insensitive'}}},{family:{name:{contains:q,mode:'insensitive'}}}]
 return gql<any>(`query($w:EnrollmentWhereInput!){enrollments(where:$w,orderBy:[{createdAt:desc}],take:100){id status mode fundingType startDate student{id firstName lastName} family{id name} program{name} location{name} tutor{displayName}}
 families(orderBy:[{name:asc}],take:300){id name students{id firstName lastName}}
 programs(where:{status:{equals:"published"}},orderBy:[{name:asc}],take:100){id name deliveryModes membershipPlans: plans(where:{status:{equals:"published"}}){id name} packages(where:{status:{equals:"published"}}){id name}}
 locations(orderBy:[{name:asc}]){id name}
 sessionSeriesList(where:{status:{equals:"active"}},take:200){id weekday startMinute program{id name} location{id name} mode}
 }`,{w:where})
}
export async function getEnrolment(id:string){return gql<any>(`query($id:ID!){enrollment(where:{id:$id}){id status mode fundingType startDate endDate endReason homeAddress preferredTimes trialAttendedAt tutorConfirmedAt
 student{id firstName lastName} family{id name} program{id name} location{name timezone} tutor{id displayName} membership{id status} studentPackage{id} plan{id summary}
 bookings(orderBy:[{startsAt:desc}],take:60){id startsAt status session{id program{name}}}
 series{ id weekday startMinute status }
 }}`,{id})}
export async function createEnrolmentAction(form:FormData){
 const d:Record<string,unknown>={familyId:s(form,'familyId'),studentId:s(form,'studentId'),programId:s(form,'programId'),mode:s(form,'mode'),seriesIds:form.getAll('seriesIds').map(String)}
 for(const k of ['planId','packageId','locationId','homeAddress','preferredTimes','promoCode'])if(s(form,k))d[k]=s(form,k)
 const r=await command(`mutation($d:JSON!,$k:String){createEnrolmentForFamily(data:$d,idempotencyKey:$k){success error id data}}`,{d,k:key(form)},'createEnrolmentForFamily')
 if(r.success)revalidatePath('/dashboard/platform/enrolments')
 return r
}
export async function pauseEnrolmentAction(form:FormData){
 const r=await command(`mutation($m:ID!,$f:String!,$u:String!,$r:String,$k:String){pauseMembership(membershipId:$m,from:$f,until:$u,reason:$r,idempotencyKey:$k){success error id}}`,{m:s(form,'membershipId'),f:s(form,'from'),u:s(form,'until'),r:s(form,'reason'),k:key(form)},'pauseMembership')
 if(r.success)revalidatePath('/dashboard/platform/enrolments','layout');return r
}
export async function endEnrolmentAction(form:FormData){
 const r=await command(`mutation($m:ID!,$mode:String!,$r:String!,$k:String){endMembership(membershipId:$m,mode:$mode,reason:$r,refund:false,idempotencyKey:$k){success error id}}`,{m:s(form,'membershipId'),mode:s(form,'mode'),r:s(form,'reason'),k:key(form)},'endMembership')
 if(r.success)revalidatePath('/dashboard/platform/enrolments','layout');return r
}
