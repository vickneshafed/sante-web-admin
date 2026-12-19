// Words and numbers the CRM screens share, so a customer reads the same in the list, on their page and in the wallet.
import { PaymentMethodOptions } from '~/constants/payment'
import type { CustomerRow, PaymentAnswer, PaymentAttention, TransactionItem, WalletStatus } from '~/types/crm'

export const crmName = (c: { first_name: string; last_name: string }) => `${c.first_name} ${c.last_name}`.trim() || 'No name'

export const crmInitials = (c: { first_name: string; last_name: string }) =>
  ((c.first_name.trim()[0] ?? '') + (c.last_name.trim()[0] ?? '')).toUpperCase() || '?'

export const crmMoney = (amount: number) =>
  `RM ${amount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const crmCount = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dayAndTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** 9 Dec 2026, in this browser's time zone. Empty when there is no date. */
export const crmDate = (iso: string | null | undefined) => (iso ? day.format(new Date(iso)) : '')
export const crmDateTime = (iso: string | null | undefined) => (iso ? dayAndTime.format(new Date(iso)) : '')

/** A date of birth is a day, not a moment: 1990-12-31 must not slide to the 30th in a time zone west of UTC. */
export const crmBirthday = (ymd: string) => (ymd ? day.format(new Date(`${ymd}T12:00:00`)) : '')

/** Today, Yesterday or "12 days ago", by this browser's calendar. */
export const crmAgo = (iso: string | null | undefined) => {
  if (!iso) return ''
  const then = new Date(iso)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(new Date()) - midnight(then)) / 86_400_000)
  if (days <= 0) return 'Today'
  return days === 1 ? 'Yesterday' : `${days.toLocaleString()} days ago`
}

/** "pickup_later" reads "Pickup later". */
export const crmWords = (text: string) => {
  const words = (text ?? '').replace(/_+/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ''
}

/** "fpx" reads "FPX" and "credit_card" "Credit Card", the names the rest of the admin uses. Anything else reads as words. */
export const crmPayment = (method: string) => PaymentMethodOptions.find((o) => o.id === method)?.name ?? crmWords(method)

/** What went wrong, in words someone can act on. */
export const crmError = (e: unknown) => {
  const err = e as { data?: { code?: string; message?: string }; message?: string }
  if (err?.data?.code === 'permission_denied') {
    return 'Your role may not see customers. Someone who manages Roles & Access can tick "Read customers" for it, under Membership Loyalty Management, Customer Management.'
  }
  return err?.data?.message || err?.message || 'Something went wrong.'
}

const PILL = {
  good: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  wait: 'bg-amber-50 text-amber-800 ring-amber-200',
  off: 'bg-slate-100 text-slate-600 ring-slate-200',
  bad: 'bg-red-50 text-red-700 ring-red-200',
}

/** Where a customer's account stands: switched off, email verified, or not verified yet. */
export const crmAccount = (c: Pick<CustomerRow, 'is_active' | 'email_verified'>) => {
  if (!c.is_active) return { label: 'Deactivated', cls: PILL.off }
  return c.email_verified ? { label: 'Verified', cls: PILL.good } : { label: 'Not verified', cls: PILL.wait }
}

export const CRM_WALLET: Record<WalletStatus, { label: string; cls: string }> = {
  unused: { label: 'Unused', cls: PILL.good },
  used: { label: 'Used', cls: PILL.off },
  expired: { label: 'Expired', cls: PILL.wait },
}

/** An order in one word: what became of it, and whether it was paid for. */
export const crmOrder = (o: { order_status: string; payment_status: string }) => {
  if (o.order_status === 'cancelled') return { label: 'Cancelled', cls: PILL.off }
  if (o.payment_status === 'refunded' || o.payment_status === 'voided') return { label: 'Refunded', cls: PILL.off }
  if (o.payment_status === 'failed') return { label: 'Payment failed', cls: PILL.bad }
  if (o.payment_status !== 'completed') return { label: 'Not paid', cls: PILL.wait }
  return { label: crmWords(o.order_status) || 'Paid', cls: PILL.good }
}

/** What was bought, in a line: "2 × Choco Luxe, Cinnamon Rush", and how many more when it is a long order. */
export const crmItems = (items: TransactionItem[], show = 2) => {
  const line = (i: TransactionItem) => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name)
  const more = items.length - show
  return items.slice(0, show).map(line).join(', ') + (more > 0 ? ` and ${more} more` : '')
}

/** Why a payment needs checking, as a pill and in a sentence. */
export const CRM_ATTENTION: Record<Exclude<PaymentAttention, ''>, { label: string; cls: string; why: string }> = {
  no_answer: {
    label: 'No answer',
    cls: PILL.wait,
    why: 'The customer started paying, but no answer came back from the bank before the order was cancelled. The money may still have been taken.',
  },
  pending: {
    label: 'Waiting',
    cls: PILL.wait,
    why: 'The payment waits for the company’s approver at the bank, or for a card review.',
  },
  paid_not_recorded: {
    label: 'Paid at FPX',
    cls: PILL.bad,
    why: 'FPX says this payment went through, but SANTE has the order unpaid. Mark it paid, or refund the customer.',
  },
}

/** A provider's answer in a word. */
export const CRM_ANSWER: Record<PaymentAnswer['result'], { label: string; cls: string }> = {
  paid: { label: 'Paid', cls: PILL.good },
  pending: { label: 'Pending', cls: PILL.wait },
  declined: { label: 'Not paid', cls: PILL.bad },
}
