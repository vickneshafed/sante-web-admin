// The Push Notifications page (Mobile App > Push Notifications), as the backend's push package answers.

export type PushAudience = 'everyone' | 'never_ordered' | 'lapsed' | 'outlet' | 'voucher' | 'birthday' | 'one'

export type PushStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'withdrawn'

/** One push with how it did. */
export interface Push {
  id: string
  title: string
  body: string
  /** The longer text under the message once it is opened in the app. */
  detail: string
  image_url: string
  audience: PushAudience
  outlet_id: string | null
  outlet_name: string
  customer_name: string
  status: PushStatus
  send_at: string
  sent_at: string | null
  /** Phones Firebase took it for, and phones it refused. */
  devices: number
  devices_failed: number
  created_at: string
  /** Customers who got it in their app inbox, and how many of them opened it there. */
  customers: number
  opened: number
  /** 0 to 1; null before anyone has it. */
  open_rate: number | null
  /** Customers who ordered soon after it went out, and what those orders brought in. */
  ordered: number
  sales: number
}

export interface PushSummary {
  days: number
  pushes: number
  customers: number
  opened: number
  open_rate: number | null
  ordered: number
  sales: number
}

export interface PushList {
  pushes: Push[]
  summary: PushSummary
  outlets: { id: string; name: string }[]
  /** False when the server has no Firebase key for the app: pushes then reach the inbox only. */
  phones_ready: boolean
  ordered_within_hours: number
  checked_at: string
}

/** How far a push to a group would go right now. */
export interface PushReach {
  customers: number
  phones: number
  /** In the group, but turned news and offers off. */
  left_out: number
  customer_name: string
}

export interface PushAudienceQuery {
  business_id?: string
  audience: PushAudience
  outlet_id?: string
  /** The one customer's phone number or email. */
  customer?: string
}

export interface PushDraft extends PushAudienceQuery {
  title: string
  body: string
  detail: string
  image_url: string
  /** When it goes out. Left out, it goes out now. */
  send_at?: string
}
