/**
 * The working day, role by role (launch bar): guardian enrols and pays by card, front desk takes cash,
 * tutor holds the session, owner sees the money and pay. Real Postgres, real Stripe TEST keys.
 * Prints the record ids it touched (DAY-WALK lines) for the launch-status file.
 */
import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { TZDate } from '@date-fns/tz'
import { getTestContext, resetDatabase, skipReason as dbSkip } from './helpers/db'
import { world, family, gql, MARK, moveSessionTo, ledgerProblems, DAY, HOUR } from './helpers/fixtures'
import * as stripe from '../features/integrations/payment/stripe'
import { stripeKeys } from '../features/keystone/lib/payments'

const skipReason = dbSkip || (!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_') ? 'Stripe test keys not set' : undefined)
let ctx: any
let prisma: any
before(async () => { if (skipReason) return; ctx = await getTestContext(); prisma = ctx.prisma; await resetDatabase(ctx) })
const say = (step: string, id: unknown) => console.log(`DAY-WALK ${step}: ${id}`)

test('day walk: enrol and pay (guardian) → cash top-up (front desk) → session held (tutor) → money and pay (owner)', { skip: skipReason }, async () => {
  const w = await world(prisma, { capacity: 4, payRate: 3000 })
  await prisma.session.update({ where: { id: w.session.id }, data: { status: 'cancelled' } })
  await prisma.program.update({ where: { id: w.program.id }, data: { locations: { connect: [{ id: w.location.id }] } } })
  const tomorrow = new TZDate(Date.now() + DAY, 'America/New_York')
  const series = await prisma.sessionSeries.create({ data: { programId: w.program.id, subjectId: w.subject.id, locationId: w.location.id, roomId: w.room.id, tutorId: w.tutor.id, weekday: tomorrow.getDay(), startMinute: 16 * 60, minutes: 60, capacity: 4, startDate: new Date(Date.now() - DAY) } })
  const plan = await prisma.membershipPlan.create({ data: { name: 'Weekly', programId: w.program.id, sessionsPerPeriod: 4, price: 18000, enrolmentFee: 5000, status: 'published' } })
  const pkg = await prisma.package.create({ data: { name: '10 hours', programId: w.program.id, hours: 10, price: 50000, expiryMonths: 6, status: 'published' } })
  const f = await family(prisma, w.roles, 1, 'Walk')

  // Guardian: enrol, pay with the 4242 test card, enrolment starts, weekly seats booked.
  const r = (await gql(ctx, f.guardian.id, `mutation($p: ID!, $pl: ID, $l: ID, $s: [ID!], $sid: ID) { startEnrolmentCheckout(programId: $p, planId: $pl, mode: "in_centre", locationId: $l, seriesIds: $s, studentId: $sid, acceptPolicies: true, saveCard: true) { success error id data } }`,
    { p: w.program.id, pl: plan.id, l: w.location.id, s: [series.id], sid: f.students[0].id })).startEnrolmentCheckout
  assert.equal(r.success, true, r.error)
  assert.equal((await prisma.enrollment.findUnique({ where: { id: r.id } })).status, 'pending_payment')
  const keys = await stripeKeys(prisma)
  const ps = await prisma.paymentSession.findUnique({ where: { id: r.data.paymentSessionId } })
  await stripe.confirmPaymentIntent(keys, ps.providerPaymentId, 'pm_card_visa', `walk-confirm:${ps.id}`)
  const done = (await gql(ctx, f.guardian.id, `mutation($ps: ID!) { completeEnrolmentCheckout(paymentSessionId: $ps) { success error id data } }`, { ps: ps.id })).completeEnrolmentCheckout
  assert.equal(done.success, true, done.error)
  assert.equal(done.data.invoiceStatus, 'paid')
  assert.equal(done.data.enrollmentStatus, 'active')
  assert.equal(done.data.bookedSeats, 4)
  const invoice = await prisma.invoice.findUnique({ where: { id: r.data.invoiceId } })
  const notice = await prisma.notificationLog.findFirst({ where: { template: 'enrolment_confirmed', relatedId: r.id } })
  assert.equal(notice?.recipient, f.guardian.email, 'enrolment confirmation goes to the family (billing email, else guardian)')
  assert.equal(notice.status, 'queued')
  say('guardian enrol+card 4242: enrolment', r.id); say('guardian invoice (paid)', `${invoice.number} ${invoice.id}`)
  say('guardian PaymentSession (captured)', ps.id)

  // Front desk: the family buys a 10-hour package and pays cash at the desk.
  const buy = (await gql(ctx, f.guardian.id, `mutation($p: ID!, $s: ID!) { purchasePackage(packageId: $p, studentId: $s) { success error id data } }`, { p: pkg.id, s: f.students[0].id })).purchasePackage
  // card form is not completed: the invoice stays open until the desk takes cash
  assert.equal(buy.success, true, buy.error)
  const cash = (await gql(ctx, w.frontDesk.id, `mutation($i: ID!, $a: Int!) { recordOfflinePayment(invoiceId: $i, amount: $a, method: "cash") { success error id data } }`, { i: buy.data.invoiceId, a: 50000 })).recordOfflinePayment
  assert.equal(cash.success, true, cash.error)
  assert.equal(cash.data.invoiceStatus, 'paid')
  assert.equal((await prisma.studentPackage.findUnique({ where: { id: buy.id } })).status, 'active')
  say('front desk cash: payment', cash.id); say('front desk invoice (paid, package credit granted)', buy.data.invoiceId)
  // a guardian cannot take cash
  const denied = (await gql(ctx, f.guardian.id, `mutation($i: ID!) { recordOfflinePayment(invoiceId: $i, amount: 1, method: "cash") { success error } }`, { i: buy.data.invoiceId })).recordOfflinePayment
  assert.equal(denied.success, false)

  // Tutor: the first booked session is held; attendance marked; only the session's tutor may.
  const booking = await prisma.booking.findFirst({ where: { enrollmentId: r.id, status: 'booked' }, orderBy: { startsAt: 'asc' } })
  await moveSessionTo(prisma, booking.sessionId, new Date(Date.now() - 2 * HOUR))
  const other = await prisma.user.findFirst({ where: { id: f.guardian.id } })
  assert.equal((await gql(ctx, other!.id, MARK, { b: booking.id, o: 'attended' })).markAttendance.success, false, 'guardian cannot mark attendance')
  const held = (await gql(ctx, w.tutorUser.id, MARK, { b: booking.id, o: 'attended' })).markAttendance
  assert.equal(held.success, true, held.error)
  assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, 'attended')
  say('tutor attended: booking', booking.id)

  // Owner: sees the payments and the tutor's pay line for the held session; ledger is consistent.
  const payments = await prisma.payment.findMany({ where: { familyId: f.family.id }, select: { id: true, amount: true, method: true, status: true } })
  assert.deepEqual(payments.map((p: any) => p.method).sort(), ['card', 'cash'])
  assert.equal(payments.reduce((s: number, p: any) => s + p.amount, 0), 23000 + 50000)
  const line = await prisma.payLine.findFirst({ where: { tutorId: w.tutor.id } })
  assert.ok(line, 'tutor earns a pay line for the held session')
  say('owner pay line', line.id); say('owner payments', payments.map((p: any) => `${p.method}:${p.amount}`).join(', '))
  const pay = await gql(ctx, w.owner.id, `query($a: String!, $b: String!) { payrollPreview(periodStart: $a, periodEnd: $b) }`, { a: new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10), b: new Date(Date.now() + DAY).toISOString().slice(0, 10) })
  assert.ok(pay.payrollPreview)
  assert.deepEqual(await ledgerProblems(prisma, [f.family.id]), [])
})
