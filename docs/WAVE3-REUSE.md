# Wave 3 reuse decisions

Capabilities: C02 (payment attempts), C10/C11 (uploads), C16 (scheduling).
Catalog location corrected: `../fleet-docs/OPENFRONT-FEATURES-CATALOG.md` (the older `~/Code` pointer is absent).

Keep tutoring's existing invoice/payment-session/Stripe adapter, attendance commands and credit ledger. They already implement authenticated GraphQL commands, transaction locks, provider idempotency and server-side settlement. No replacement checkout or upload endpoint.

For durable local uploads adapt `openfront-tutor/features/keystone/lib/storage.ts`: a server-owned absolute upload root, created before use, mounted outside the release directory. Retain tutoring's S3 virtual-host policy and private file ownership checks. Public images need a disk route because Next's production public directory is not a durable runtime upload server. Private documents remain behind `allowedFile`, never the public route. No schema change.

Evidence: run storage tests, real scratch-Postgres commands, Stripe test-key payment tests and production build. Provider confirmation must be real; skipped/failed checks are not completion. No hosting or paid resources authorized.
