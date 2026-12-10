// The Command Center on the Home page: what POST /api/admin/insights/command-center returns. Money is in ringgit.

export interface CommandCenterQuery {
  /** Days such as 2026-12-31, by Malaysia's calendar, both included. */
  from?: string
  to?: string
  outlet_id?: string
}

/** How a run of days did. The expense fields are null for someone who may not open the Full Report. */
export interface InsightTotals {
  /** Net sales: completed, paid orders, after discounts; the Full Report's net sales. */
  revenue: number
  orders: number
  average_order: number
  /** App customers who bought; walk-in customers leave no name. */
  customers: number
  new_customers: number
  discounts: number
  /** Ingredients of the items sold, for products whose ingredients and prices are set. */
  food_cost: number
  /** 0 to 1: the share of item sales whose cost is known. */
  cost_known_share: number
  gross_profit: number
  food_cost_percent: number | null
  labour: number | null
  other_expenses: number | null
  labour_percent: number | null
  expense_entries: number | null
  labour_entries: number | null
  /** Null when no expense was recorded for these days. */
  net_profit: number | null
}

export interface InsightDay {
  day: string
  revenue: number
  orders: number
  customers: number
  food_cost: number
  labour: number | null
  other_expenses: number | null
}

export interface InsightSplit {
  key: string
  name: string
  revenue: number
  orders: number
  previous_revenue: number
  previous_orders: number
}

export interface InsightHour {
  hour: number
  orders: number
  revenue: number
}

export interface InsightItem {
  product_id: string
  name: string
  image_url: string
  quantity: number
  sales: number
  share: number
}

export type InsightOrderState = 'paid' | 'unpaid' | 'failed' | 'refunded' | 'cancelled'

export interface InsightRecentOrder {
  id: string
  order_number: string
  order_date: string
  outlet_name: string
  channel: string
  order_type: string
  total: number
  state: InsightOrderState
}

export type InsightAlertKind = 'pos_offline' | 'orders_waiting' | 'on_hold' | 'payments_failed'

export interface InsightAlert {
  kind: InsightAlertKind
  level: 'critical' | 'warning' | 'info'
  title: string
  detail: string
  outlet_id?: string
}

export interface InsightOutlet {
  id: string
  name: string
  /** open, on-hold or closed */
  status: string
}

export interface CommandCenter {
  from: string
  to: string
  previous_from: string
  previous_to: string
  days: number
  outlet_id: string
  outlets: InsightOutlet[]
  shows_expenses: boolean
  current: InsightTotals
  previous: InsightTotals
  daily: InsightDay[]
  previous_daily: InsightDay[]
  channels: InsightSplit[]
  outlet_sales: InsightSplit[]
  hours: InsightHour[]
  top_items: InsightItem[]
  recent: InsightRecentOrder[]
  alerts: InsightAlert[]
  /** Plain sentences worked out from the figures by fixed rules. */
  summary: string[]
  checked_at: string
}

/** One row of a ranked bar list: a channel, an outlet. */
export interface RankedRow {
  key: string
  name: string
  value: number
  valueText: string
  /** Under the name, such as "46% of net sales · was 38%". */
  detail?: string
}
