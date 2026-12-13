import Link from 'next/link'
import { PageContainer } from '@/features/dashboard/components/PageContainer'
import { DataTable, Empty, Notice, PageHeader, Section, Td } from '@/features/platform/lib/ui'
import { OfflinePayment, RefundPayment } from '@/features/platform/families/components/FamilyForms'
import { CreditNote, ExpireCredits } from '../components/BillingForms'
import { getBilling } from '../actions/billing'
export default async function BillingPage() {
  const r = await getBilling()
  return <PageContainer title="Billing" breadcrumbs={[{ type: 'page', label: 'Billing' }]}><div className="grid gap-5 p-4 md:p-6"><PageHeader title="Billing" actions={r.ok && r.data.authenticatedItem?.role?.canIssueRefunds ? <ExpireCredits /> : null} />
    {!r.ok ? <Notice tone="alert">{r.error}</Notice> : <>
      <Section title="Invoices" count={r.data.invoices.length}>{r.data.invoices.length ? <DataTable label="Invoices" head={[{ label: 'Invoice / family' }, { label: 'Balance' }, { label: 'Payments / actions' }]}>{r.data.invoices.map(i => <tr key={i.id}><Td>#{i.number} · {i.status}<p><Link className="underline" href={`/dashboard/platform/families/${i.family?.id}?tab=invoices`}>{i.family?.name}</Link></p></Td><Td>{i.currency} {(Math.max(0,i.total-i.amountPaid-i.amountCredited)/100).toFixed(2)}<p className="text-xs">Total {(i.total/100).toFixed(2)} · paid {(i.amountPaid/100).toFixed(2)} · credited {(i.amountCredited/100).toFixed(2)}</p></Td><Td><div className="flex flex-wrap gap-2">{i.total > i.amountPaid + i.amountCredited ? <OfflinePayment familyId={i.family?.id} invoiceId={i.id} due={i.total-i.amountPaid-i.amountCredited} /> : null}{r.data.authenticatedItem?.role?.canIssueRefunds ? <CreditNote id={i.id} /> : null}{i.payments.map((p: any) => <span key={p.id}>{p.status} · {(p.amount/100).toFixed(2)} {r.data.authenticatedItem?.role?.canIssueRefunds && p.amount > p.refundedAmount ? <RefundPayment familyId={i.family?.id} paymentId={p.id} max={p.amount-p.refundedAmount} /> : null}</span>)}</div></Td></tr>)}</DataTable> : <Empty>No invoices.</Empty>}</Section>
      <Section title="Packages sold" count={r.data.studentPackages.length}>{r.data.studentPackages.length ? <DataTable label="Packages sold" head={[{ label: 'Student' }, { label: 'Package' }, { label: 'Status / expiry' }]}>{r.data.studentPackages.map(p => <tr key={p.id}><Td>{p.student?.firstName} {p.student?.lastName}</Td><Td>{p.package?.name} · {p.hours} hours · {(p.price/100).toFixed(2)}</Td><Td>{p.status} · {p.expiresAt?.slice(0,10) || 'No expiry'}</Td></tr>)}</DataTable> : <Empty>No packages sold.</Empty>}</Section>
    </>}
  </div></PageContainer>
}
