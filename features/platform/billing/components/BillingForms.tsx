'use client'
import { Input } from '@/components/ui/input'
import { DrawerForm, Field } from '@/features/platform/lib/forms'
import { creditNoteAction, expireCreditAction } from '../actions/billing'
export function CreditNote({ id }: { id: string }) {
  return <DrawerForm trigger="Credit note" title="Issue credit note" action={creditNoteAction}><input type="hidden" name="invoiceId" value={id} /><input type="hidden" name="idempotencyKey" value={crypto.randomUUID()} /><Field id={`amount-${id}`} label="Amount"><Input id={`amount-${id}`} name="amount" type="number" min="0.01" step="0.01" required /></Field><Field id={`reason-${id}`} label="Reason"><Input id={`reason-${id}`} name="reason" required /></Field></DrawerForm>
}
export function ExpireCredits() { return <DrawerForm trigger="Expire due credits" title="Expire credits due now" action={expireCreditAction}><p className="text-sm">Processes only grants whose expiry has passed.</p></DrawerForm> }
