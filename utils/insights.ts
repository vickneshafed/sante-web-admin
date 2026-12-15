// What the Command Center on the Home page needs besides the call: days by Malaysia's calendar, the quick ranges,
// figures written out, the change from the days before, the little trend lines, and the export.
import type { CommandCenter, DishClass, InsightOrderState, MenuIntelligence, ProductSales, PromotionSale } from '@/types/insights'
import { crmMoney } from '@/utils/crm'

// ------------------------------------------------------------------------------------------------------------- days

/** A day such as 2026-12-31. */
export const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`))

/** Today by Malaysia's calendar, whatever the computer's clock is set to. */
export const malaysiaToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

const utc = (day: string) => new Date(`${day}T00:00:00Z`)

export const addDays = (day: string, n: number) => {
  const d = utc(day)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** How many days from `from` to `to`, both included. */
export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000) + 1

export const MAX_DAYS = 366

export type RangeKey = 'today' | '7d' | '30d' | '90d' | 'month' | 'last-month' | 'custom'

export const RANGES: { key: Exclude<RangeKey, 'custom'>; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
]

/** The first and last day of a quick range, ending today. */
export const rangeDays = (key: Exclude<RangeKey, 'custom'>, today: string) => {
  const firstOfMonth = `${today.slice(0, 8)}01`
  switch (key) {
    case 'today':
      return { from: today, to: today }
    case '7d':
      return { from: addDays(today, -6), to: today }
    case '90d':
      return { from: addDays(today, -89), to: today }
    case 'month':
      return { from: firstOfMonth, to: today }
    case 'last-month': {
      const end = addDays(firstOfMonth, -1)
      return { from: `${end.slice(0, 8)}01`, to: end }
    }
    default:
      return { from: addDays(today, -29), to: today }
  }
}

const shortDay = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDay = new Intl.DateTimeFormat('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** 1 Dec */
export const dayLabel = (day: string) => shortDay.format(utc(day))
/** Tue, 1 Dec 2026 */
export const dayLong = (day: string) => longDay.format(utc(day))

/** 1 Dec – 30 Dec 2026, or 10 Dec 2026 for one day, or 15 Dec 2025 – 10 Jan 2026 across a year. */
export const periodLabel = (from: string, to: string) => {
  if (from === to) return `${dayLabel(from)} ${from.slice(0, 4)}`
  if (from.slice(0, 4) === to.slice(0, 4)) return `${dayLabel(from)} – ${dayLabel(to)} ${to.slice(0, 4)}`
  return `${dayLabel(from)} ${from.slice(0, 4)} – ${dayLabel(to)} ${to.slice(0, 4)}`
}

/** 12 PM */
export const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 >= 12 ? 'PM' : 'AM'}`

// ---------------------------------------------------------------------------------------------------------- figures

/** RM 1,234.50, and −RM 216.80 for a loss. */
export const money = (amount: number) => (amount < 0 ? `−${crmMoney(-amount)}` : crmMoney(amount))

/** RM 1.2K on a chart's axis. */
export const moneyShort = (amount: number) =>
  `RM ${new Intl.NumberFormat('en-MY', { notation: 'compact', maximumFractionDigits: 1 }).format(amount)}`

export const count = (n: number) => n.toLocaleString('en-MY')

export const percent = (value: number) => `${value.toFixed(1)}%`

/** How a figure moved since the days before, and whether that is good. */
export interface Delta {
  text: string
  direction: 'up' | 'down' | 'flat'
  tone: 'good' | 'bad' | 'neutral'
}

const delta = (moved: number, text: string, upIsGood: boolean): Delta =>
  moved === 0
    ? { text, direction: 'flat', tone: 'neutral' }
    : { text, direction: moved > 0 ? 'up' : 'down', tone: moved > 0 === upIsGood ? 'good' : 'bad' }

/**
 * The change as a percentage of what it was. Nothing to set it against (it was 0) gives null, not an infinite rise;
 * an amount that was below zero, such as a loss, is compared in ringgit instead.
 */
export const changeOf = (now: number, before: number, upIsGood = true, inMoney = false): Delta | null => {
  if (before === 0) return now === 0 ? delta(0, 'No change', upIsGood) : null
  if (before < 0 && inMoney) {
    const moved = Math.round((now - before) * 100) / 100
    return delta(moved, crmMoney(Math.abs(moved)), upIsGood)
  }
  const moved = ((now - before) / Math.abs(before)) * 100
  const size = Math.abs(moved)
  if (size < 0.05) return delta(0, 'No change', upIsGood)
  return delta(moved, `${size < 10 ? size.toFixed(1) : Math.round(size).toLocaleString('en-MY')}%`, upIsGood)
}

/** The change of a percentage, in points: 31.2% against 29.0% is 2.2 points. */
export const pointsOf = (now: number | null, before: number | null, upIsGood: boolean): Delta | null => {
  if (now === null || before === null) return null
  const moved = Math.round((now - before) * 10) / 10
  return delta(moved, moved === 0 ? 'No change' : `${Math.abs(moved).toFixed(1)} pts`, upIsGood)
}

export const CHANNEL: Record<string, string> = {
  store_outlet: 'In store',
  membership_app: 'Santé app',
  grabfood: 'GrabFood',
  shopeefood: 'ShopeeFood',
}

export const ORDER_TYPE: Record<string, string> = {
  dine_in: 'Dine-in',
  take_away: 'Takeaway',
  delivery: 'Delivery',
  pickup: 'Pickup',
  pickup_later: 'Pickup later',
  other: 'Other',
}

export const ORDER_STATE: Record<InsightOrderState, { label: string; cls: string }> = {
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  unpaid: { label: 'Not paid', cls: 'bg-amber-50 text-amber-900 ring-amber-200' },
  failed: { label: 'Payment failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  refunded: { label: 'Refunded', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
}

/**
 * The places in the menu engineering matrix, and the dishes that have none. Each place has its own colour, checked for
 * colour blindness together with the others (the dataviz validator, all pairs); a dish's corner of the matrix says the
 * same thing, so the colour is never all there is.
 */
/** What kind of promotion a row of the Product Sales page is. */
export const PROMOTION_KIND: Record<PromotionSale['kind'], string> = { voucher: 'Voucher', free_item: 'Free item', none: 'None' }

export const DISH_CLASS: Record<DishClass, { label: string; plural: string; hint: string; color: string; badge: string }> = {
  star: { label: 'Star', plural: 'Stars', hint: 'Popular, and earns at least the average.', color: '#00A859', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  plowhorse: { label: 'Plowhorse', plural: 'Plowhorses', hint: 'Popular, but earns below the average.', color: '#257de0', badge: 'bg-blue-50 text-blue-800 ring-blue-200' },
  puzzle: { label: 'Puzzle', plural: 'Puzzles', hint: 'Earns at least the average, but sells little.', color: '#f2a600', badge: 'bg-amber-50 text-amber-900 ring-amber-200' },
  dog: { label: 'Dog', plural: 'Dogs', hint: 'Sells little, and earns below the average.', color: '#ee7fac', badge: 'bg-pink-50 text-pink-800 ring-pink-200' },
  not_costed: { label: 'No cost', plural: 'No cost known', hint: 'Sold, but its ingredients or their prices are not set.', color: '#94a3b8', badge: 'bg-slate-100 text-slate-700 ring-slate-200' },
  not_sold: { label: 'Not sold', plural: 'Not sold', hint: 'None sold in these days.', color: '#cbd5e1', badge: 'bg-white text-slate-600 ring-slate-300' },
}

// ---------------------------------------------------------------------------------------------------- trend lines

/** A line through the values, drawn in a box `width` by `height`. A missing value (null) breaks the line. */
export const sparkPath = (values: (number | null)[], width: number, height: number) => {
  const known = values.filter((v): v is number => v !== null && Number.isFinite(v))
  if (known.length < 2) return ''
  const min = Math.min(...known)
  const span = Math.max(...known) - min
  const step = width / (values.length - 1)
  let path = ''
  let drawing = false
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) {
      drawing = false
      return
    }
    const y = span === 0 ? height / 2 : height - ((v - min) / span) * height
    path += `${drawing ? 'L' : 'M'}${(i * step).toFixed(1)} ${y.toFixed(1)} `
    drawing = true
  })
  return path.trim()
}

/** The wash under a sparkline: only for a line with no breaks in it. */
export const sparkArea = (values: (number | null)[], width: number, height: number) => {
  if (values.some((v) => v === null || !Number.isFinite(v))) return ''
  const line = sparkPath(values, width, height)
  return line ? `${line} L${width} ${height} L0 ${height} Z` : ''
}

// ----------------------------------------------------------------------------------------------------------- export

/**
 * One cell of a CSV file. Text a spreadsheet would run as a formula (=, +, -, @ at the start) is made plain text with a
 * leading quote mark; numbers, negative ones included, stay numbers.
 */
const cell = (value: unknown) => {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text))) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const fixed = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toFixed(2))

/** Every figure of the page, as a CSV file that opens in Excel: totals, each day, channels, outlets, best sellers. */
export const commandCenterCsv = (c: CommandCenter, outletName: string) => {
  const rows: unknown[][] = [
    ['Santé Command Center'],
    ['Days', `${c.from} to ${c.to}`],
    ['Compared with', `${c.previous_from} to ${c.previous_to}`],
    ['Outlet', outletName],
    ['Worked out at', c.checked_at],
    [],
    ['Figure', 'These days', 'The days before'],
    ['Net sales (RM)', fixed(c.current.revenue), fixed(c.previous.revenue)],
    ['Orders', c.current.orders, c.previous.orders],
    ['Average order (RM)', fixed(c.current.average_order), fixed(c.previous.average_order)],
    ['App customers', c.current.customers, c.previous.customers],
    ['New app customers', c.current.new_customers, c.previous.new_customers],
    ['Discounts (RM)', fixed(c.current.discounts), fixed(c.previous.discounts)],
    ['Food cost (RM)', fixed(c.current.food_cost), fixed(c.previous.food_cost)],
    ['Share of item sales with a known cost (%)', fixed(c.current.cost_known_share * 100), fixed(c.previous.cost_known_share * 100)],
    ['Gross profit (RM)', fixed(c.current.gross_profit), fixed(c.previous.gross_profit)],
    ['Food cost (% of net sales)', fixed(c.current.food_cost_percent), fixed(c.previous.food_cost_percent)],
  ]
  if (c.shows_expenses) {
    rows.push(
      ['Staff pay (RM)', fixed(c.current.labour), fixed(c.previous.labour)],
      ['Staff pay (% of net sales)', fixed(c.current.labour_percent), fixed(c.previous.labour_percent)],
      ['Other expenses (RM)', fixed(c.current.other_expenses), fixed(c.previous.other_expenses)],
      ['Net profit (RM)', fixed(c.current.net_profit), fixed(c.previous.net_profit)],
    )
  }
  rows.push(
    [],
    ['Day', 'Net sales (RM)', 'Orders', 'App customers', 'Food cost (RM)', ...(c.shows_expenses ? ['Staff pay (RM)', 'Other expenses (RM)'] : []),
      'Day before', 'Net sales then (RM)', 'Orders then'],
  )
  c.daily.forEach((d, i) => {
    const p = c.previous_daily[i]
    rows.push([d.day, fixed(d.revenue), d.orders, d.customers, fixed(d.food_cost), ...(c.shows_expenses ? [fixed(d.labour), fixed(d.other_expenses)] : []),
      p?.day ?? '', fixed(p?.revenue), p?.orders ?? ''])
  })
  const splits = (title: string, list: CommandCenter['channels']) => {
    rows.push([], [title, 'Net sales (RM)', 'Orders', 'Net sales before (RM)', 'Orders before'])
    list.forEach((s) => rows.push([s.name, fixed(s.revenue), s.orders, fixed(s.previous_revenue), s.previous_orders]))
  }
  splits('Channel', c.channels)
  splits('Outlet', c.outlet_sales)
  rows.push([], ['Best seller', 'Sold', 'Sales (RM)', 'Share of item sales (%)'])
  c.top_items.forEach((it) => rows.push([it.name, it.quantity, fixed(it.sales), fixed(it.share * 100)]))
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

/** Every figure of the Menu Intelligence page, as a CSV file: totals, each dish, each category, the suggestions. */
export const menuCsv = (m: MenuIntelligence, outletName: string, categoryName: string) => {
  const rows: unknown[][] = [
    ['Santé Menu Intelligence'],
    ['Days', `${m.from} to ${m.to}`],
    ['Compared with', `${m.previous_from} to ${m.previous_to}`],
    ['Outlet', outletName],
    ['Category', categoryName],
    ['Worked out at', m.checked_at],
    ['Sales are each dish\'s lines: add-ons chosen with it in, order discounts not taken off. Costs are its recipe at today\'s ingredient prices.'],
    [],
    ['Figure', 'These days', 'The days before'],
    ['Dish sales (RM)', fixed(m.current.sales), fixed(m.previous.sales)],
    ['Dishes sold', m.current.quantity, m.previous.quantity],
    ['Different dishes sold', m.current.dishes, m.previous.dishes],
    ['Sales of dishes with a known cost (RM)', fixed(m.current.costed_sales), fixed(m.previous.costed_sales)],
    ['Their ingredients (RM)', fixed(m.current.food_cost), fixed(m.previous.food_cost)],
    ['Their gross profit (RM)', fixed(m.current.gross_profit), fixed(m.previous.gross_profit)],
    ['Their margin (%)', fixed(m.current.margin_percent), fixed(m.previous.margin_percent)],
    ['Share of dish sales with a known cost (%)', fixed(m.current.cost_known_share * 100), fixed(m.previous.cost_known_share * 100)],
    ['Popular from (sold)', fixed(m.matrix.popular_at)],
    ['Average earned by a dish (RM)', fixed(m.matrix.profitable_at)],
    [],
    ['Dish', 'Categories', 'Place', 'On a menu', 'Sold', 'Sold before', 'Sales (RM)', 'Sales before (RM)', 'Share of dish sales (%)',
      'Share of dishes sold (%)', 'Average price (RM)', 'Ingredients each (RM)', 'Earned each (RM)', 'Margin (%)', 'Gross profit (RM)'],
  ]
  m.dishes.forEach((d) => rows.push([d.name, d.categories.join('; '), DISH_CLASS[d.class].label, d.on_menu ? 'Yes' : 'No', d.quantity, d.previous_quantity,
    fixed(d.sales), fixed(d.previous_sales), fixed(d.share * 100), fixed(d.mix * 100), fixed(d.average_price), fixed(d.unit_cost), fixed(d.unit_margin),
    fixed(d.margin_percent), fixed(d.gross_profit)]))
  rows.push([], ['Category', 'Dishes sold', 'Sold', 'Sales (RM)', 'Sales before (RM)', 'Share of dish sales (%)', 'Share with a known cost (%)',
    'Gross profit of costed dishes (RM)', 'Their margin (%)'])
  m.category_sales.forEach((c) => rows.push([c.name, c.dishes, c.quantity, fixed(c.sales), fixed(c.previous_sales), fixed(c.share * 100),
    fixed(c.cost_known_share * 100), fixed(c.gross_profit), fixed(c.margin_percent)]))
  rows.push([], ['Suggestion', 'What the figures show', 'What menu engineering suggests'])
  m.suggestions.forEach((s) => rows.push([s.title, s.fact, s.advice]))
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

/**
 * Every figure of the Product Sales page as sheets of rows, for an Excel file: the summary, each product, each
 * promotion and each add-on. Amounts are numbers, so Excel can add them up.
 */
export const productSalesSheets = (m: ProductSales, outletName: string, categoryName: string) => {
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : Math.round(v * 100) / 100)
  const line = (name: string, f: (t: ProductSales['current']) => number | null) => [name, num(f(m.current)), num(f(m.previous))]
  const summary: unknown[][] = [
    ['Santé Product Sales'],
    ['Days', `${m.from} to ${m.to}`],
    ['Compared with', `${m.previous_from} to ${m.previous_to}`],
    ['Outlet', outletName],
    ['Category', categoryName],
    ['Worked out at', m.checked_at],
    [],
    ['Figure', 'These days', 'The days before'],
    line('Items sold', (t) => t.quantity),
    line('Of them, on a voucher', (t) => t.voucher_quantity),
    line('Of them, given free', (t) => t.free_quantity),
    line('Gross at menu price (RM)', (t) => t.gross),
    line('Free items at menu price (RM)', (t) => t.free_worth),
    line('Voucher discounts (RM)', (t) => t.voucher_discount),
    line('Net sales (RM)', (t) => t.net),
    line('Net sales of products with a known cost (RM)', (t) => t.costed_net),
    line('Their ingredients (RM)', (t) => t.cost),
    line('Their profit after discounts (RM)', (t) => t.profit),
    line('Their margin (%)', (t) => t.margin_percent),
    line('Share of gross with a known cost (%)', (t) => t.cost_known_share * 100),
    [],
    ['What stands out'],
    ...m.notes.map((n) => [n]),
    [],
    ['Gross is each product at the price charged, and the free ones at today\'s menu price.'],
    ['A voucher\'s discount is on the whole order: it is spread over the order\'s items by what each brought in.'],
    ['Net is gross less both, before service charge, tax and rounding. Ingredients are priced as they are today.'],
  ]
  const products: unknown[][] = [['Product', 'Categories', 'Items sold', 'On a voucher', 'Given free', 'Sold before', 'Gross (RM)', 'Free items (RM)',
    'Voucher share (RM)', 'Net (RM)', 'Net before (RM)', 'Ingredients each (RM)', 'Ingredients (RM)', 'Profit after discounts (RM)', 'Margin (%)']]
  m.products.forEach((p) => products.push([p.name, p.categories.join('; '), p.quantity, p.voucher_quantity, p.free_quantity, p.previous_quantity, num(p.gross),
    num(p.free_worth), num(p.voucher_discount), num(p.net), num(p.previous_net), num(p.unit_cost), num(p.cost), num(p.profit), num(p.margin_percent)]))
  const c = m.current
  products.push(['Total', '', c.quantity, c.voucher_quantity, c.free_quantity, m.previous.quantity, num(c.gross), num(c.free_worth), num(c.voucher_discount),
    num(c.net), num(m.previous.net), '', num(c.cost), num(c.profit), num(c.margin_percent)])
  const promotions: unknown[][] = [['Promotion', 'Kind', 'Code', 'Orders', 'Customers', 'Items', 'Gross (RM)', 'Took off (RM)', 'Net (RM)', 'Per order (RM)',
    'Bought alongside (RM)', 'Orders that bought alongside', 'Ingredients of the free items (RM)']]
  m.promotions.forEach((p) => promotions.push([p.name, PROMOTION_KIND[p.kind], p.code, p.orders, p.customers, p.quantity, num(p.gross), num(p.discount), num(p.net),
    num(p.average_order), p.kind === 'free_item' ? num(p.alongside) : '', p.kind === 'free_item' ? p.alongside_orders : '', num(p.cost)]))
  const addOns: unknown[][] = [['Add-on', 'Group', 'Sold', 'Orders', 'Value at today\'s price (RM)', 'Items sold with it', 'Items that offer it sold', 'Taken (%)']]
  m.add_ons.forEach((a) => addOns.push([a.name, a.group, a.quantity, a.orders, num(a.value), a.taken, a.offered, num(a.take_rate === null ? null : a.take_rate * 100)]))
  return [
    { name: 'Summary', rows: summary },
    { name: 'By product', rows: products },
    { name: 'By promotion', rows: promotions },
    { name: 'Add-ons', rows: addOns },
  ]
}

/** A name as part of a file name: "Santé KLCC" is "sante-klcc". */
export const slugOf = (name: string) =>
  name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Saves text as a file. The byte-order mark makes Excel read é and other letters right. */
export const downloadText = (fileName: string, text: string, type = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
