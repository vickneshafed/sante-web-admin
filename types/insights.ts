// The Command Center on the Home page: what POST /api/admin/insights/command-center returns. Money is in ringgit.

export interface CommandCenterQuery {
  /** Days such as 2026-12-31, by Malaysia's calendar, both included. */
  from?: string
  to?: string
  outlet_id?: string
}

/** How a run of days did. The expense fields are null for someone who may not open the Full Report. */
export interface InsightTotals {
  /** Net sales: paid orders that were not cancelled, after discounts; the Full Report's net sales. */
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
  /** In a list whose rows can be picked, this one cannot: an outlet that is gone. */
  fixed?: boolean
}

// ------------------------------------------------------------------------------------------------- Menu Intelligence
// What POST /api/admin/insights/menu returns.

export interface MenuQuery extends CommandCenterQuery {
  category_id?: string
}

/** star, plowhorse, puzzle, dog: a place in the matrix. not_costed: sold, cost not known. not_sold: none sold. */
export type DishClass = 'star' | 'plowhorse' | 'puzzle' | 'dog' | 'not_costed' | 'not_sold'

/** A product sold in these days or the days before, or on a menu now. */
export interface Dish {
  product_id: string
  name: string
  image_url: string
  /** The menu's categories it is in, in the menu's order. */
  categories: string[]
  category_ids: string[]
  /** Whether an outlet in view has it on its menu now. */
  on_menu: boolean
  quantity: number
  /** Its lines' totals: add-ons chosen with it in, order discounts not taken off. */
  sales: number
  previous_quantity: number
  previous_sales: number
  /** 0 to 1: its share of the dishes sold, by count. */
  mix: number
  /** 0 to 1: its share of their sales. */
  share: number
  average_price: number | null
  /** Its recipe's ingredients at today's prices; null when the recipe or a price is missing. */
  unit_cost: number | null
  gross_profit: number | null
  unit_margin: number | null
  margin_percent: number | null
  class: DishClass
}

export interface MenuTotals {
  /** How many different dishes sold. */
  dishes: number
  quantity: number
  sales: number
  costed_sales: number
  food_cost: number
  gross_profit: number
  /** 0 to 1: the share of sales whose cost is known. */
  cost_known_share: number
  margin_percent: number | null
}

/** A category's dishes; a dish in two categories counts in both. id is '' for the dishes in none. */
export interface MenuCategorySales {
  id: string
  name: string
  dishes: number
  quantity: number
  sales: number
  previous_sales: number
  share: number
  cost_known_share: number
  gross_profit: number
  margin_percent: number | null
}

export interface MenuSuggestion {
  kind: 'below_cost' | 'not_costed' | 'falling' | 'plowhorse' | 'puzzle' | 'dog' | 'not_sold' | 'star'
  level: 'critical' | 'warning' | 'info' | 'good'
  title: string
  /** What the figures show. */
  fact: string
  /** What menu engineering suggests doing: a suggestion, not a measure. */
  advice: string
  product_ids: string[]
}

export interface MenuIntelligence {
  from: string
  to: string
  previous_from: string
  previous_to: string
  days: number
  outlet_id: string
  category_id: string
  outlets: InsightOutlet[]
  categories: { id: string; name: string }[]
  current: MenuTotals
  previous: MenuTotals
  /** The picked category's, best selling first. */
  dishes: Dish[]
  /** Every category, whichever is picked. */
  category_sales: MenuCategorySales[]
  matrix: {
    /** How many a dish must sell to be popular. */
    popular_at: number
    /** What a dish must earn to be profitable: the average over the costed dishes sold. */
    profitable_at: number | null
  }
  suggestions: MenuSuggestion[]
  checked_at: string
}

// ------------------------------------------------------------------------------------------------- Product Sales
// What POST /api/admin/insights/product-sales returns.

export interface ProductSalesQuery {
  from?: string
  to?: string
  outlet_id?: string
  category_id?: string
}

/** What some lines brought in, and what the promotions took off them. */
export interface SalesFigures {
  quantity: number
  /** Of them, in an order that used a voucher. */
  voucher_quantity: number
  /** Of them, given free. */
  free_quantity: number
  /** The lines at the price charged, and the free ones at today's menu price. */
  gross: number
  free_worth: number
  /** Their share of their orders' voucher discounts. */
  voucher_discount: number
  /** Gross less both, before service charge, tax and rounding. */
  net: number
}

export interface SalesTotals extends SalesFigures {
  /** Different products sold. */
  products: number
  /** The products whose ingredient cost is known: their net, their cost, and what was left. */
  costed_net: number
  cost: number
  profit: number
  /** 0 to 1: their share of the gross. */
  cost_known_share: number
  margin_percent: number | null
}

export interface ProductSale extends SalesFigures {
  product_id: string
  name: string
  image_url: string
  categories: string[]
  category_ids: string[]
  previous_quantity: number
  previous_net: number
  /** One portion's ingredients at today's prices; null when the recipe or a price is missing. */
  unit_cost: number | null
  /** For every one sold, the free ones too. */
  cost: number | null
  /** Net less cost: what was left after discounts. */
  profit: number | null
  margin_percent: number | null
}

export interface PromotionSale {
  kind: 'voucher' | 'free_item' | 'none'
  id: string
  name: string
  /** A voucher's code. */
  code: string
  orders: number
  customers: number
  /** The items it applied to: a voucher's order's items, or the free ones. */
  quantity: number
  gross: number
  /** What it took off: the voucher's discount, or the free ones at menu price. */
  discount: number
  net: number
  average_order: number | null
  /** A free item only: what was paid for in the same orders, and in how many of them. */
  alongside: number
  alongside_orders: number
  /** A free item only: the free ones' ingredients; null when not known. */
  cost: number | null
}

export interface AddOnSale {
  option_id: string
  name: string
  group: string
  quantity: number
  orders: number
  /** At today's add-on price. */
  value: number
  /** How many of the products that offer it were sold with it, out of `offered` sold. */
  taken: number
  offered: number
  /** 0 to 1; null when none of those products sold. */
  take_rate: number | null
}

export interface ProductSales {
  from: string
  to: string
  previous_from: string
  previous_to: string
  days: number
  outlet_id: string
  category_id: string
  outlets: InsightOutlet[]
  categories: { id: string; name: string }[]
  current: SalesTotals
  previous: SalesTotals
  /** The products sold in these days, by what was left. */
  products: ProductSale[]
  /** The vouchers and free item promos by what they took off, then the lines on none. */
  promotions: PromotionSale[]
  add_ons: AddOnSale[]
  /** What stands out, in words. */
  notes: string[]
  checked_at: string
}
