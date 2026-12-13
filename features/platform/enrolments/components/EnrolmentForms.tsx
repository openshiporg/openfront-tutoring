'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DrawerForm, Field } from '@/features/platform/lib/forms'
import { selectClass } from '@/features/platform/lib/ui'
import { createEnrolmentAction, endEnrolmentAction, pauseEnrolmentAction } from '../actions/enrolments'

export function CreateEnrolment({families,programs,locations,series}:{families:any[];programs:any[];locations:any[];series:any[]}){
 const [family,setFamily]=useState(''),[program,setProgram]=useState(''),[funding,setFunding]=useState('plan'),[mode,setMode]=useState('in_centre'),[location,setLocation]=useState('')
 const router=useRouter();const f=families.find(f=>f.id===family),p=programs.find(p=>p.id===program)
 return <DrawerForm trigger="New enrolment" title="Enrol a student" description="Creates the real enrolment and invoice. It stays pending payment until the invoice is paid. Prices and credits come from the chosen plan or package." triggerVariant="primary" submitLabel="Create enrolment" action={async form=>{const r=await createEnrolmentAction(form);if(r.success&&r.id)router.push(`/dashboard/platform/enrolments/${r.id}`);return r}}>
 <Field id="en-f" label="Family"><select id="en-f" name="familyId" className={selectClass} required value={family} onChange={e=>setFamily(e.target.value)}><option value="">Choose…</option>{families.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
 <Field id="en-st" label="Student"><select key={family} id="en-st" name="studentId" className={selectClass} required defaultValue=""><option value="">Choose…</option>{f?.students.map((s:any)=><option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}</select></Field>
 <Field id="en-p" label="Programme"><select id="en-p" name="programId" className={selectClass} required value={program} onChange={e=>setProgram(e.target.value)}><option value="">Choose…</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
 <Field id="en-fund" label="Funding"><select id="en-fund" value={funding} onChange={e=>setFunding(e.target.value)} className={selectClass}><option value="plan">Membership</option><option value="package">Package</option></select></Field>
 <Field id="en-choice" label={funding==='plan'?'Membership plan':'Package'} wide><select key={`${program}-${funding}`} id="en-choice" name={funding==='plan'?'planId':'packageId'} className={selectClass} required defaultValue=""><option value="">Choose…</option>{(funding==='plan'?p?.membershipPlans:p?.packages)?.map((x:any)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
 <Field id="en-mode" label="Delivery"><select id="en-mode" name="mode" value={mode} onChange={e=>setMode(e.target.value)} className={selectClass}>{['in_centre','online','in_home'].filter(m=>!p||p.deliveryModes?.includes(m)).map(m=><option key={m} value={m}>{m==='in_centre'?'In centre':m==='online'?'Online':'At home'}</option>)}</select></Field>
 <Field id="en-l" label="Centre"><select id="en-l" name="locationId" value={location} onChange={e=>setLocation(e.target.value)} required={mode==='in_centre'} className={selectClass}><option value="">No centre</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
 {mode==='in_home'?<Field id="en-a" label="Home address" wide><Input id="en-a" name="homeAddress" required/></Field>:null}
 <Field id="en-series" label="Weekly group times (optional)" wide><div className="grid gap-2 text-sm">{series.filter(s=>s.program?.id===program&&s.mode===mode&&(!location||s.location?.id===location)).map(s=><label key={s.id}><input type="checkbox" name="seriesIds" value={s.id}/> {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.weekday]} {String(Math.floor(s.startMinute/60)).padStart(2,'0')}:{String(s.startMinute%60).padStart(2,'0')} · {s.location?.name??'Online / home'}</label>)}</div></Field>
 <Field id="en-times" label="Preferred times / matching notes" wide><Textarea id="en-times" name="preferredTimes"/></Field>
 <Field id="en-promo" label="Promo code" wide><Input id="en-promo" name="promoCode"/></Field>
 </DrawerForm>
}
export function EnrolmentLifecycle({membershipId}:{membershipId:string}){return <>
 <DrawerForm trigger="Pause" title="Pause enrolment and membership" description="Uses membership policy: billing and credit pause together, and affected bookings are released." action={pauseEnrolmentAction} submitLabel="Pause"><input type="hidden" name="membershipId" value={membershipId}/><Field id="ep-f" label="From"><Input id="ep-f" name="from" type="date" required/></Field><Field id="ep-u" label="Until"><Input id="ep-u" name="until" type="date" required/></Field><Field id="ep-r" label="Reason" wide><Input id="ep-r" name="reason"/></Field></DrawerForm>
 <DrawerForm trigger="End" title="End enrolment and membership" action={endEnrolmentAction} submitLabel="End membership"><input type="hidden" name="membershipId" value={membershipId}/><Field id="ee-mode" label="When" wide><select id="ee-mode" name="mode" className={selectClass}><option value="notice">At the end of the notice period</option><option value="now">Now (no refund)</option></select></Field><Field id="ee-r" label="Reason" wide><Input id="ee-r" name="reason" required/></Field></DrawerForm>
 </>}
