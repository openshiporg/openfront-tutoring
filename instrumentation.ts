/**
 * Runs the centre's own housekeeping inside the server, so a box with no cron still bills, generates
 * sessions, sends email and settles card payments whose webhook never arrived.
 *  - every 5 minutes: read back pending card payments from Stripe and settle them (idempotent);
 *  - once the last daily run is more than 23 hours old: the full daily jobs (one run at a time by
 *    advisory lock, so several instances or POST /api/jobs/daily cannot overlap).
 * Production server only; failures are logged and retried at the next tick.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NODE_ENV !== 'production') return
  const g = globalThis as any
  if (g.__tutoringScheduler) return
  g.__tutoringScheduler = true

  const tick = async () => {
    try {
      const { keystoneContext } = await import('./features/keystone/context')
      const prisma = keystoneContext.sudo().prisma
      const { runDailyJobs } = await import('./features/keystone/lib/jobs')
      const { reconcilePendingPayments } = await import('./features/keystone/lib/payments')
      const settings = await prisma.businessSettings.findUnique({ where: { id: 1 }, select: { lastDailyJobsAt: true } }).catch(() => null)
      const business = await prisma.business.findUnique({ where: { id: 1 }, select: { onboardedAt: true } }).catch(() => null)
      if (!business?.onboardedAt) return
      const last = settings?.lastDailyJobsAt?.getTime() ?? 0
      if (Date.now() - last > 23 * 3_600_000) await runDailyJobs(prisma)
      else await reconcilePendingPayments(prisma)
    } catch (error) {
      console.error('scheduler tick failed:', (error as Error)?.message)
    }
  }
  setTimeout(tick, 60_000).unref?.()
  setInterval(tick, 5 * 60_000).unref?.()
}
