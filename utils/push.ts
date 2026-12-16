// Words, dates and small sums for the Push Notifications pages.
import type { Push, PushAudience, PushStatus } from '@/types/push'

/** The groups a push can go to, in the order the form offers them. */
export const PUSH_AUDIENCES: { key: PushAudience; label: string; hint: string }[] = [
  { key: 'everyone', label: 'Everyone', hint: 'Every customer who left news and offers on.' },
  { key: 'never_ordered', label: 'Signed up, never ordered', hint: 'A nudge towards a first order.' },
  { key: 'lapsed', label: 'Have not ordered in 30 days', hint: 'Customers who ordered before and went quiet.' },
  { key: 'outlet', label: 'Ordered at an outlet', hint: 'Customers who ordered at the outlet you pick.' },
  { key: 'voucher', label: 'Holding an unused voucher', hint: 'A reminder to use it before it runs out.' },
  { key: 'birthday', label: 'Birthday this month', hint: 'Customers born in this month.' },
  { key: 'one', label: 'One customer (a test)', hint: 'Send it to your own phone first, to see how it looks.' },
]

/** Who a push went to, in a few words: "Ordered at Santé KLCC", "Test: Ann Lee". */
export const pushAudience = (p: Pick<Push, 'audience' | 'outlet_name' | 'customer_name'>) => {
  if (p.audience === 'outlet') return p.outlet_name ? `Ordered at ${p.outlet_name}` : 'Ordered at an outlet'
  if (p.audience === 'one') return p.customer_name ? `Test: ${p.customer_name}` : 'One customer (a test)'
  return PUSH_AUDIENCES.find((a) => a.key === p.audience)?.label ?? p.audience
}

export const PUSH_STATUS: Record<PushStatus, { label: string; cls: string }> = {
  scheduled: { label: 'Scheduled', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  sending: { label: 'Sending', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  sent: { label: 'Sent', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  withdrawn: { label: 'Taken back', cls: 'bg-red-50 text-red-700 ring-red-200' },
}

// Customers are in Malaysia, so every time on these pages is Malaysia's, whatever the browser's own zone.
const ZONE = 'Asia/Kuala_Lumpur'
const whenParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
})
// h23, not hour12: false, which some browsers answer with 24 at midnight.
const hourOf = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' })
const clockOf = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Thu 17 Dec, 10:00 am. */
export const pushWhen = (iso: string | Date | null | undefined) => {
  if (!iso) return ''
  const part = Object.fromEntries(whenParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return `${part.weekday} ${part.day} ${part.month}, ${part.hour}:${part.minute} ${String(part.dayPeriod).toLowerCase()}`
}

/** The hour of the day in Malaysia, 0 to 23. */
export const pushHour = (iso: string | Date) => Number(hourOf.format(new Date(iso)))

/** 14:05, Malaysia's clock, as a time field wants it. */
export const pushClock = (date: Date) => clockOf.format(date)

/** 2026-12-17: the day in Malaysia, as a date field wants it. */
export const pushDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(date)

/** A day and a time on Malaysia's clock, as the moment they name. */
export const pushMoment = (day: string, time: string) => new Date(`${day}T${time}:00+08:00`)

/** Phones are left alone from 10 at night to 8 in the morning. */
export const pushIsNight = (at: Date) => {
  const hour = pushHour(at)
  return hour >= 22 || hour < 8
}

/** 4.6%: a share from 0 to 1 as a percentage. A dash when there is nothing to take a share of. */
export const pushRate = (rate: number | null | undefined) => (rate === null || rate === undefined ? '—' : `${(rate * 100).toFixed(1)}%`)

/** Whether a push went out to a real group: tests and stopped ones say nothing about what works. */
export const pushCounts = (p: Push) => p.audience !== 'one' && (p.status === 'sent' || p.status === 'sending') && p.customers > 0

/** What went wrong, in words someone can act on. The picture upload answers in plain text, the rest as { message }. */
export const pushError = (e: unknown) => {
  const err = e as { data?: { code?: string; message?: string } | string; message?: string }
  if (typeof err?.data === 'string') return err.data.trim() || 'Something went wrong.'
  if (err?.data?.code === 'permission_denied') {
    return 'Your role may not send pushes. Someone who manages Roles & Access can tick "Manage announcement" for it, under Communication Management.'
  }
  return err?.data?.message || err?.message || 'Something went wrong.'
}
