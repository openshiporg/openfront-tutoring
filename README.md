# Openfront Tutoring

Back office and storefront for a tutoring centre: families enrol students in programmes, pay by card or at the desk, book weekly seats, tutors hold sessions and mark attendance, and the owner sees money, credit and tutor pay.

Next.js 16 + Keystone 6 (Prisma 6.5, Postgres). Live demo below.

## Demo

| | |
|---|---|
| **Product** | [Openfront Tutoring](https://openship.org/products/openfront-tutoring) |
| **Storefront** | [tutoring.openship.org](https://tutoring.openship.org) |
| **Dashboard** | [tutoring.openship.org/dashboard](https://tutoring.openship.org/dashboard) |
| **User** | `tutoring@openship.org` |
| **Password** | `qaCWukTbm5bQyJGYA98QleGq22vr_JT_TE4` |

## The main workflow (all of it is tested against real Postgres and Stripe test keys)

1. **Enrol:** guardian picks a programme, plan or package and a weekly series (`startEnrolmentCheckout`). An invoice and a pending enrolment are written first.
2. **Pay:** Stripe card (test card 4242 on test keys) via a PaymentSession, or cash/cheque/transfer recorded by front desk (`recordOfflinePayment`). Paying fulfils the invoice once: enrolment goes active, membership credit is granted, the next 4 weekly seats are booked.
3. **Session held:** the session's tutor marks attendance (`markAttendance`); credit is debited and a pay line accrues for the tutor.
4. **Money:** owner sees invoices, payments, refunds (`refundPayment`), credit notes, reconciliation and payroll runs.

Walk it: `tests/day-walk.test.ts` (prints the record ids).

## Where things live

| What | Where |
|---|---|
| Lists (models) | `features/keystone/models/*.ts` (people, catalogue, learning, operations, money, identity) |
| Commands (every status change) | `features/keystone/mutations/*.ts`, built on `features/keystone/lib/command.ts` (`runCommand`: one transaction, idempotency key, actor loaded from DB, `after` hook for side effects) |
| Domain rules | `features/keystone/lib/` (`booking`, `ledger`, `enrolment`, `invoices`, `payments`, `webhook`, `schedule`, `pay`, `fees`, `files`, `storage`) |
| Roles and permissions | `features/keystone/access.ts`, `lib/roles.ts`, `lib/actor.ts` (`canAt(actor, flag, locationId)`) |
| Stripe adapter | `features/integrations/payment/stripe.ts` (REST, idempotency keys, no card data stored) |
| Back office UI | `app/dashboard/(admin)/platform/*` thin pages over `features/platform/*` slices |
| Storefront | `app/(storefront)`, `features/storefront` |
| Webhooks | `app/api/payment-webhooks/[providerCode]` |
| Files | `app/api/files/[...path]` (private, checks the user), `app/uploads/images/[filename]` (public images only) |

## Rules to keep when adding a feature

- A new status change is a command in `mutations/` using `runCommand`, `transition`/`cas` and `recordChange` (ChangeEvent). Never update status from the UI.
- Money is integer minor units. Write the local fact first, call Stripe outside any DB transaction, trust only a server-side read of the PaymentIntent. Never put provider HTTP inside `transaction(...)` (it holds the lock and expires after 120 s).
- Register what a paid invoice does with `registerFulfilment(kind, fn)` (see `lib/enrolment.ts`); it runs exactly once.
- Check permissions with `canAt` per location, not a role name.
- Add a test in `tests/` next to the nearest one.

## Run, migrate, test

```bash
npm run dev          # keystone build, prisma migrate deploy, next dev
npm run build        # same, then next build
npm run migrate:gen -- --name <name>   # new migration (use the scratch database; see the openfront-prisma-migrations skill)
npm test             # real Postgres: set DATABASE_URL (a scratch database); payments tests also need STRIPE_SECRET_KEY (sk_test_), STRIPE_WEBHOOK_SECRET
```

On a slow remote database run test files one at a time (`node --import tsx --test tests/booking.test.ts`); tests set `COMMAND_TX_TIMEOUT_MS=600000` themselves.

## Settings

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres |
| `SESSION_SECRET` | **Must be set on any live box**; the code falls back to a testing string |
| `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments (or the owner enters them in Settings → Payments). Test keys on demo boxes |
| `UPLOAD_DIR` | Where uploads are stored on disk (default `./uploads`); mount a persistent volume here |
| `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_ENDPOINT` | Optional object storage instead of disk |
| `SMTP_*`, `SMTP_STORE_LINK` | Email (password links, confirmations); without SMTP the notice is logged as failed, nothing breaks |

## Deploying

Needs a live box with a Postgres, a persistent `UPLOAD_DIR`, `SESSION_SECRET` and Stripe keys. `docker/` holds a Dockerfile and notes. Hosting is not created by this repo.
