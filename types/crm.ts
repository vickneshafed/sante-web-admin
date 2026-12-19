import type { Meta } from './common'

/** The quick lists above the customers table. '' is everyone. */
export type CustomerList = '' | 'verified' | 'unverified' | 'new' | 'no_orders' | 'vouchers'
export type CustomerSort = 'joined' | 'name' | 'spend' | 'orders' | 'last_order' | 'points' | 'vouchers'

/** One customer of the app. Orders and spend count paid orders only. */
export interface CustomerRow {
  id: string
  first_name: string
  last_name: string
  email: string
  phone_number: string
  email_verified: boolean
  is_active: boolean
  is_vip: boolean
  created_at: string | null
  tier_name: string
  points: number
  orders: number
  spend: number
  last_order_at: string | null
  /** Every voucher they were given, and the ones they can still use. */
  vouchers: number
  vouchers_unused: number
}

export interface CustomerQuery {
  list?: CustomerList
  search?: string
  sort?: CustomerSort
  page: number
  page_size: number
}

export interface CustomerPage {
  meta: Meta
  data: CustomerRow[]
}

/** How many customers are on each quick list. */
export type CustomerSummary = Record<'everyone' | Exclude<CustomerList, ''>, number>

export type WalletStatus = 'unused' | 'used' | 'expired'

/** One voucher one customer holds. A free_item is the free item of the launch promo. */
export interface WalletRow {
  id: string
  kind: 'voucher' | 'free_item'
  name: string
  voucher_type: string
  code: string
  status: WalletStatus
  received_at: string | null
  valid_to: string | null
  used_at: string | null
  customer_id: string
  customer_name: string
  customer_email: string
  customer_phone: string
  email_verified: boolean
}

/** How many vouchers stand where, before the status filter. */
export interface WalletCounts {
  total: number
  unused: number
  used: number
  expired: number
}

export interface WalletQuery {
  customer_id?: string
  status?: WalletStatus | ''
  search?: string
  page: number
  page_size: number
}

export interface WalletPage {
  meta: Meta
  data: WalletRow[]
  counts: WalletCounts
}

/** The customer's app on one platform, as it last reported itself. */
export interface AppInstall {
  platform: string
  version: string
  patch: number | null
  last_seen_at: string | null
}

export interface CustomerDetail {
  customer: CustomerRow
  /** A day such as 1990-12-31, or empty. */
  date_of_birth: string
  newsletter: boolean
  last_sign_in_at: string | null
  signed_in: boolean
  wallet: WalletCounts
  apps: AppInstall[]
}

export interface CustomerOrder {
  id: string
  order_number: string
  order_date: string | null
  outlet_name: string
  order_type: string
  order_status: string
  payment_status: string
  payment_method: string
  total: number
  voucher_discount: number
}

export interface CustomerOrderPage {
  meta: Meta
  data: CustomerOrder[]
}

/** The quick lists above the transactions table. '' is every transaction; 'check' the app payments to check. */
export type TransactionList = '' | 'paid' | 'unpaid' | 'failed' | 'refunded' | 'cancelled' | 'check'

/** Where an order stands, in one word. */
export type OrderState = Exclude<TransactionList, '' | 'check'>

/**
 * Why an app payment of the last 7 days needs checking with its provider: no answer came back before the order was
 * cancelled, it waits for an approver or a review, or FPX told an admin it went through while SANTE has it unpaid.
 */
export type PaymentAttention = '' | 'no_answer' | 'pending' | 'paid_not_recorded'

export interface TransactionQuery {
  list?: TransactionList
  search?: string
  /** Days such as 2026-12-31, by Malaysia's calendar, both included. */
  from?: string
  to?: string
  page: number
  page_size: number
}

/** One product of an order, and how many. */
export interface TransactionItem {
  name: string
  quantity: number
}

/** One order, with who placed it. A deleted account has no name, email or phone number left. */
export interface TransactionRow {
  id: string
  order_number: string
  receipt_number: string
  order_date: string | null
  outlet_name: string
  order_type: string
  order_status: string
  payment_status: string
  state: OrderState
  attention: PaymentAttention
  payment_method: string
  total: number
  voucher_discount: number
  customer_id: string
  customer_deleted: boolean
  customer_name: string
  customer_email: string
  customer_phone: string
  email_verified: boolean
  items: TransactionItem[]
}

/** How many transactions stand where, before the list filter, and what the paid ones came to. */
export interface TransactionCounts {
  total: number
  paid: number
  unpaid: number
  failed: number
  refunded: number
  cancelled: number
  check: number
  paid_amount: number
}

export interface TransactionPage {
  meta: Meta
  data: TransactionRow[]
  counts: TransactionCounts
}

/** An app order, as its payment page shows it. */
export interface PaymentOrder {
  id: string
  business_id: string
  order_number: string
  receipt_number: string
  order_date: string
  created_at: string
  /** When it last changed, such as when the payment window cancelled it. */
  updated_at: string | null
  outlet_name: string
  order_type: string
  order_status: string
  payment_status: string
  state: OrderState
  total: number
  payment_method: string
  /** The provider the payment went to, when it is one SANTE hears back from. */
  provider: '' | 'fpx' | 'cybersource'
  /** The bank the customer picked at FPX. */
  bank: string
  banking: '' | 'personal' | 'corporate'
  customer_id: string | null
  customer_name: string
  customer_deleted: boolean
}

/** A payment started at the provider for the order. */
export interface PaymentAttempt {
  id: string
  at: string
  amount: number
  status: string
  method: string
  /** SANTE's reference, the order number for FPX. */
  reference: string
  /** The reference the provider was given. */
  gateway_reference: string
  error: string
}

/** One answer a provider gave about the order's payment. */
export interface PaymentAnswer {
  at: string
  provider: string
  /** bank: the provider told SANTE; browser: it came back with the customer's browser; check: FPX was asked; settle: an admin marked it paid. */
  source: 'bank' | 'browser' | 'check' | 'settle'
  result: 'paid' | 'pending' | 'declined'
  code: string
  meaning: string
  amount: number | null
  /** FPX's transaction id, or CyberSource's. */
  reference: string
  /** The bank, or the card and its last four digits. */
  bank: string
  /** Who asked FPX or marked it paid. Empty when the customer's app asked. */
  asked_by: string
  fields: Record<string, string>
}

export interface PaymentStory {
  order: PaymentOrder
  attempts: PaymentAttempt[]
  answers: PaymentAnswer[]
  attention: PaymentAttention
  /** The payment went to FPX, so FPX can be asked about it. */
  can_check: boolean
  /** The person signed in may mark the business's app payments paid. */
  may_mark_paid: boolean
}

/** FPX's answer when asked now, next to SANTE's side. */
export interface PaymentCheck {
  ours: OrderState
  theirs: PaymentAnswer
  /** The reference FPX was asked about. */
  looked_up_by: string
  agree: boolean
  can_mark_paid: boolean
  /** Why it may not be marked paid though FPX says it went through. */
  blocked: string
}

export interface MarkPaidResult {
  state: OrderState
  already: boolean
}
