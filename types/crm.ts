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

/** The quick lists above the transactions table. '' is every transaction. */
export type TransactionList = '' | 'paid' | 'unpaid' | 'failed' | 'refunded' | 'cancelled'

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
  state: Exclude<TransactionList, ''>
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
  paid_amount: number
}

export interface TransactionPage {
  meta: Meta
  data: TransactionRow[]
  counts: TransactionCounts
}
