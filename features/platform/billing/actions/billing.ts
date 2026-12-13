'use server'
import { revalidatePath } from 'next/cache'
import { command, gql, s } from '@/features/platform/families/lib/gql'
export async function getBilling() {
  return gql<{ invoices: any[]; studentPackages: any[]; authenticatedItem: any }>(`query {
    authenticatedItem { ... on User { role { canIssueRefunds } } }
    invoices(orderBy: [{ createdAt: desc }], take: 200) { id number status total amountPaid amountCredited currency family { id name } payments { id amount refundedAmount status } }
    studentPackages(orderBy: [{ purchasedAt: desc }], take: 100) { id status hours price purchasedAt expiresAt student { firstName lastName } package { name } }
  }`)
}
export async function creditNoteAction(form: FormData) {
  const r = await command(`mutation($id: ID!, $amount: Int!, $reason: String!, $k: String) { issueCreditNote(invoiceId: $id, amount: $amount, reason: $reason, idempotencyKey: $k) { success error id data } }`, { id: s(form, 'invoiceId'), amount: Math.round(Number(s(form, 'amount')) * 100), reason: s(form, 'reason'), k: s(form, 'idempotencyKey') }, 'issueCreditNote')
  if (r.success) revalidatePath('/dashboard/platform/billing')
  return r
}
export async function expireCreditAction() {
  const r = await command(`mutation { expireCredits { success error id data } }`, {}, 'expireCredits')
  if (r.success) revalidatePath('/dashboard/platform/billing')
  return r
}
