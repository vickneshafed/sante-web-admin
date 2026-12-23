<script setup lang="ts">
// Home. For someone who may see sales it is the Command Center: how the business did over some days against the days
// before, where the money came from, what sold, the last orders, and what needs someone now. Every figure is also a
// control: a figure goes on the chart when it is picked, a day on the chart opens by the hour, an outlet narrows the
// page to itself, and the latest orders can be searched. Every figure comes from what SANTE records; what it does not
// record is said to be missing, never filled in. Anyone else gets every page they may open, as big buttons. Everyone
// gets the VIP code.
import {
  ArrowLeft, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Copy, Download, Ellipsis, Info, LoaderCircle, OctagonAlert, Printer,
  Receipt, RefreshCw, ShoppingBag, Store, Ticket, TriangleAlert, Users, Wallet,
} from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import FigureCard from '@/components/custom/insights/FigureCard.vue'
import DeltaChip from '@/components/custom/insights/DeltaChip.vue'
import RankedBars from '@/components/custom/insights/RankedBars.vue'
import DailyChart from '@/components/custom/insights/DailyChart.vue'
import LatestOrders from '@/components/custom/insights/LatestOrders.vue'
import { buildSidebarSections } from '~/utils/sidebarMenu'
import { menuIcons } from '~/utils/menuIcons'
import { useToast } from '~/components/ui/toast/use-toast'
import {
  CHANNEL, RANGES, changeOf, commandCenterCsv, count, dayLabel, dayLong, downloadText, hourLabel, malaysiaToday, money, moneyShort, percent,
  periodLabel, pointsOf, slugOf, type Delta, type RangeKey,
} from '~/utils/insights'
import type { CommandCenter, InsightAlert, InsightDay, InsightHour, RankedRow } from '@/types/insights'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Home` })

// The layout has loaded who is signed in before any page is drawn.
const profileStore = useMyProfileStore()
const { generateVipCode } = useUsers()
const { getCommandCenter } = useInsights()
const { toast } = useToast()

const can = (permission: string) => {
  try {
    return profileStore.checkPermission(permission)
  } catch {
    return false
  }
}
const seesSales = computed(() => can('read_finance_overview'))
const businessId = computed(() => (profileStore.myProfile?.business_id as string) || '')
const firstName = computed(() => profileStore.myProfile?.first_name?.trim() || '')

// The greeting follows the clock in Malaysia, wherever the person or the server is.
const greetingNow = () => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()))
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}
const greeting = ref(greetingNow())

// ------------------------------------------------------------------------------------------------- days and outlet

// The address keeps the view, so a link or a refresh shows the same days and outlet.
const { today, range, customFrom, customTo, outletId, days, rangeProblem, pickCustom, kept, remember } = useInsightPeriod()

// A day opened from the chart remembers the days it was opened from, to go back to them in one press.
const cameFrom = ref<{ range: RangeKey; from: string; to: string; label: string } | null>(null)
const rangeChoice = computed<RangeKey>({
  get: () => range.value,
  set: (key) => {
    cameFrom.value = null
    if (key === 'custom') pickCustom()
    else range.value = key
  },
})

// ---------------------------------------------------------------------------------------------------------- loading

const data = ref<CommandCenter | null>(null)
const loading = ref(false)
// The look every two minutes is a quiet one: the figures stay as they are while it runs.
const quietly = ref(false)
const error = ref('')

// Only the newest request may fill the page: an older, slower answer must not overwrite it.
let request = 0
let askedAt = 0
const load = async (background = false) => {
  if (!seesSales.value || rangeProblem.value) return
  const mine = ++request
  askedAt = Date.now()
  // A quiet look that takes over from one the person asked for is not quiet.
  quietly.value = background && (!loading.value || quietly.value)
  loading.value = true
  try {
    const res = await getCommandCenter({ from: days.value.from, to: days.value.to, outlet_id: outletId.value || undefined })
    if (mine !== request) return
    data.value = res
    error.value = ''
  } catch (e: any) {
    if (mine !== request) return
    // An outlet from an old link that is gone, not this business's, or mangled on the way: show every outlet instead.
    const noSuchOutlet = e?.statusCode === 404 || e?.data?.code === 'not_found' || (e?.data?.code === 'invalid_argument' && /outlet_id/.test(e?.data?.message ?? ''))
    if (outletId.value && noSuchOutlet) {
      outletId.value = ''
      return
    }
    // In this page's own words: crmError's are about customers.
    error.value = e?.data?.code === 'permission_denied' ? 'Your role may not see sales figures any more' : e?.data?.message || 'The server could not be reached'
  } finally {
    if (mine === request) loading.value = false
  }
}

watch([() => days.value.from, () => days.value.to, outletId, rangeProblem], () => {
  if (rangeProblem.value) return
  remember()
  load()
})

// What needs someone changes by the minute: look again every two minutes while the page is in view, and on coming back
// to it when the figures are older than that. The quick ranges move on at midnight with it, and the greeting with the hour.
let ticker: ReturnType<typeof setInterval> | undefined
const look = () => {
  if (document.visibilityState !== 'visible') return
  today.value = malaysiaToday()
  greeting.value = greetingNow()
  load(true)
}
// A computer that slept ran no timer, so what counts is how long ago the figures were asked for.
const lookIfOld = () => Date.now() - askedAt >= 120_000 && look()
// Refresh reads "today" again as well: a page left open overnight asks for the new day.
const refresh = () => {
  if (loading.value) return
  today.value = malaysiaToday()
  load()
}
// A printer does not draw the chart again: it keeps the width it had on screen, which can be wider than the paper.
// With a viewBox for the time of the printing, the print rules at the foot of this file can shrink it to fit.
const fitChart = (e: Event) =>
  document.querySelectorAll('#command-center .apexcharts-canvas > svg').forEach((svg) =>
    e.type === 'beforeprint' ? svg.setAttribute('viewBox', `0 0 ${svg.getAttribute('width')} ${svg.getAttribute('height')}`) : svg.removeAttribute('viewBox'))
onMounted(() => {
  load()
  ticker = setInterval(look, 120_000)
  document.addEventListener('visibilitychange', lookIfOld)
  window.addEventListener('beforeprint', fitChart)
  window.addEventListener('afterprint', fitChart)
})
onBeforeUnmount(() => {
  request++
  clearInterval(ticker)
  document.removeEventListener('visibilitychange', lookIfOld)
  window.removeEventListener('beforeprint', fitChart)
  window.removeEventListener('afterprint', fitChart)
})

// ------------------------------------------------------------------------------------------------------- the figures

const outletName = computed(() => data.value?.outlets.find((o) => o.id === data.value?.outlet_id)?.name ?? 'All outlets')
const oneDay = computed(() => data.value?.days === 1)
const checkedAt = computed(() =>
  data.value ? new Intl.DateTimeFormat('en-MY', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(data.value.checked_at)) : '',
)
const compared = computed(() => {
  const c = data.value
  if (!c) return ''
  return `${c.days === 1 ? 'the day before' : `the ${c.days} days before`}, ${periodLabel(c.previous_from, c.previous_to)}`
})

// A figure that can go on the chart: by day always, and by hour where the hours are recorded.
type Measure = 'revenue' | 'orders' | 'average' | 'customers' | 'gross' | 'food'
const axisCount = (v: number) => (Number.isInteger(v) ? count(v) : '')
const MEASURE: Record<Measure, {
  name: string
  help: string
  format: (v: number) => string
  axis: (v: number) => string
  day: (d: InsightDay) => number | null
  hour?: (h: InsightHour) => number | null
}> = {
  revenue: {
    name: 'Net sales', help: 'Orders that were paid for and not cancelled, after discounts: the net sales of the Full Report.',
    format: money, axis: moneyShort, day: (d) => d.revenue, hour: (h) => h.revenue,
  },
  orders: {
    name: 'Orders', help: 'Orders that were paid for and not cancelled.',
    format: count, axis: axisCount, day: (d) => d.orders, hour: (h) => h.orders,
  },
  average: {
    name: 'Average order', help: 'Net sales divided by the number of orders.',
    format: money, axis: moneyShort, day: (d) => (d.orders ? d.revenue / d.orders : null), hour: (h) => (h.orders ? h.revenue / h.orders : null),
  },
  customers: {
    name: 'App customers', help: 'Members who bought, in the app or with their account at the till. Walk-in customers leave no name, so they are not counted.',
    format: count, axis: axisCount, day: (d) => d.customers,
  },
  gross: {
    name: 'Gross profit', help: 'Net sales less what the ingredients of the items sold cost.',
    format: money, axis: moneyShort, day: (d) => d.revenue - d.food_cost,
  },
  food: {
    name: 'Food cost', help: 'What the ingredients of the items sold cost, as a share of net sales. Lower is better.',
    format: percent, axis: (v) => `${Math.round(v)}%`, day: (d) => (d.revenue ? (d.food_cost / d.revenue) * 100 : null),
  },
}

// The figure the person put on the chart. One that cannot be drawn for these days (no hours recorded for it, or a cost
// that is not known) gives way to net sales until it can be drawn again.
const measure = ref<Measure>('revenue')
const costKnown = computed(() => (data.value?.current.cost_known_share ?? 0) > 0)
const chartable = (m: Measure) => !(oneDay.value && !MEASURE[m].hour) && !((m === 'gross' || m === 'food') && !costKnown.value)
const charted = computed<Measure>(() => (chartable(measure.value) ? measure.value : 'revenue'))

const sales = computed(() => {
  const c = data.value
  if (!c) return []
  const cur = c.current
  const prev = c.previous
  return [
    { key: 'revenue' as Measure, icon: Wallet, value: money(cur.revenue), delta: changeOf(cur.revenue, prev.revenue), before: `Was ${money(prev.revenue)}` },
    { key: 'orders' as Measure, icon: ShoppingBag, value: count(cur.orders), delta: changeOf(cur.orders, prev.orders), before: `Was ${count(prev.orders)}` },
    {
      key: 'average' as Measure, icon: Receipt, value: cur.orders ? money(cur.average_order) : 'No orders',
      delta: cur.orders && prev.orders ? changeOf(cur.average_order, prev.average_order) : null,
      before: prev.orders ? `Was ${money(prev.average_order)}` : 'No orders before',
    },
    {
      key: 'customers' as Measure, icon: Users, value: count(cur.customers), delta: changeOf(cur.customers, prev.customers),
      before: `${count(cur.new_customers)} new · was ${count(prev.customers)}`,
    },
  ]
})

// Profit and what it cost to make. Expenses include staff pay: only for someone who may open the Full Report, where
// they are listed.
const profit = computed(() => {
  const c = data.value
  if (!c) return null
  const cur = c.current
  const prev = c.previous
  const sold = cur.revenue > 0
  const known = cur.cost_known_share > 0
  const rows: { key: string; measure?: Measure; label: string; value: string; delta: Delta | null; before?: string; note?: string }[] = [
    {
      key: 'gross', measure: 'gross', label: 'Gross profit', value: known || !sold ? money(cur.gross_profit) : 'Not known',
      delta: (known || !sold) && prev.cost_known_share > 0 ? changeOf(cur.gross_profit, prev.gross_profit, true, true) : null,
      before: prev.cost_known_share > 0 ? `Was ${money(prev.gross_profit)}` : undefined,
    },
    {
      key: 'food', measure: 'food', label: 'Food cost',
      value: known && cur.food_cost_percent !== null ? percent(cur.food_cost_percent) : sold ? 'Not known' : 'No sales',
      delta: known && prev.cost_known_share > 0 ? pointsOf(cur.food_cost_percent, prev.food_cost_percent, false) : null,
      before: known ? `${money(cur.food_cost)} of ingredients` : undefined,
    },
  ]
  if (c.shows_expenses) {
    const paid = (cur.labour_entries ?? 0) > 0
    rows.push({
      key: 'labour', label: 'Staff pay',
      value: !paid ? 'Not recorded' : cur.labour_percent !== null ? percent(cur.labour_percent) : money(cur.labour ?? 0),
      delta: paid ? pointsOf(cur.labour_percent, prev.labour_percent, false) : null,
      before: !paid ? undefined : cur.labour_percent !== null ? `${money(cur.labour ?? 0)} paid` : 'Paid, with no sales to set it against',
      note: paid ? undefined : 'No staff pay was recorded as an expense for these days.',
    })
    // Net profit takes the ingredients off as well: where their cost is not known it is not known either, and it is not
    // set against days whose cost was not known (days with no sales had no ingredients to take off).
    const net = known || !sold ? cur.net_profit : null
    const netBefore = prev.cost_known_share > 0 || prev.revenue <= 0 ? prev.net_profit : null
    rows.push({
      key: 'net', label: 'Net profit', value: net !== null ? money(net) : 'Not known',
      delta: net !== null && netBefore !== null ? changeOf(net, netBefore, true, true) : null,
      before: netBefore !== null ? `Was ${money(netBefore)}` : undefined,
      note: cur.net_profit === null ? 'No expenses were recorded for these days.' : undefined,
    })
  }
  const note = !sold
    ? ''
    : !known
      ? 'No product sold has its ingredients and their prices set.'
      : cur.cost_known_share < 0.995
        ? `Ingredient cost is known for ${Math.round(cur.cost_known_share * 100)}% of item sales.`
        : ''
  return {
    rows,
    note,
    about: c.shows_expenses
      ? 'Net sales less the ingredients, then less the expenses the outlets recorded. Staff pay is a share of net sales.'
      : 'Net sales less what the ingredients of the items sold cost.',
  }
})

// The chart: the picked figure by day, or by hour when the days are just one.
interface Plot { labels: string[]; titles: string[]; current: (number | null)[]; previous?: (number | null)[]; previousTitles?: string[] }
const chart = computed<Plot | null>(() => {
  const c = data.value
  if (!c) return null
  const m = MEASURE[charted.value]
  if (c.days === 1) {
    const hours = Array.from({ length: 24 }, (_, h) => c.hours.find((x) => x.hour === h) ?? { hour: h, orders: 0, revenue: 0 })
    return {
      labels: hours.map((h) => hourLabel(h.hour)),
      titles: hours.map((h) => `${hourLabel(h.hour)} to ${hourLabel(h.hour + 1)}`),
      current: hours.map(m.hour ?? (() => null)),
    }
  }
  // A cost that was not known in the days before would draw as a profit as large as the sales: leave that line out.
  const before = (charted.value !== 'gross' && charted.value !== 'food') || c.previous.cost_known_share > 0
  return {
    labels: c.daily.map((d) => dayLabel(d.day)),
    titles: c.daily.map((d) => dayLong(d.day)),
    current: c.daily.map(m.day),
    previous: before ? c.previous_daily.map(m.day) : undefined,
    previousTitles: before ? c.previous_daily.map((d) => dayLabel(d.day)) : undefined,
  }
})
const plotted = computed(() => !!chart.value && [...chart.value.current, ...(chart.value.previous ?? [])].some((v) => !!v))
const said = (v: number | null | undefined) => (v === null || v === undefined ? '—' : MEASURE[charted.value].format(v))
// The chart's figures as a table, for reading exact amounts and for opening a day without a mouse.
const showTable = ref(false)

// Where the charted figure is kept in full, if the person may open it.
const chartLink = computed(() => {
  switch (charted.value) {
    case 'revenue':
      return { to: '/finance/overview', label: 'Open Overview' }
    case 'orders':
      return can('read_finance_transaction') ? { to: '/finance/transaction', label: 'Open Transactions' } : null
    case 'customers':
      return can('read_customer') ? { to: '/crm/customers', label: 'Open Customers' } : null
    case 'gross':
    case 'food':
      return can('read_finance_full_report') ? { to: '/finance/full-report', label: 'Open the Full Report' } : null
  }
  return null
})

// A control that is gone once it is pressed hands the keyboard to the heading of what it changed.
const focusOn = (id: string) => nextTick(() => document.getElementById(id)?.focus({ preventScroll: true }))

// A figure picked from further down the page: the chart it went on comes into view.
const chartIt = (m: Measure) => {
  measure.value = m
  document.getElementById('cc-chart')?.scrollIntoView({ block: 'nearest' })
}

// The figures on screen are not of the days picked: their load is on its way, it failed, or the days were refused.
const stale = computed(() => !!data.value && (data.value.from !== days.value.from || data.value.to !== days.value.to))
// A day on the chart opens by the hour; one press goes back to the days it was opened from. Only from figures that are
// of the days picked: a second press while a day is still loading must not take that day for the way back. While they
// are not, the chart and the "By hour" buttons say so by being off.
const openDay = (i: number) => {
  const c = data.value
  const day = c?.daily[i]?.day
  if (!c || !day || c.days === 1 || stale.value) return
  cameFrom.value = {
    range: range.value,
    from: customFrom.value,
    to: customTo.value,
    label: range.value === 'custom' ? periodLabel(c.from, c.to) : (RANGES.find((r) => r.key === range.value)?.label ?? '').toLowerCase(),
  }
  customFrom.value = day
  customTo.value = day
  range.value = 'custom'
  focusOn('cc-chart')
}
const closeDay = () => {
  const back = cameFrom.value
  if (!back) return
  cameFrom.value = null
  customFrom.value = back.from
  customTo.value = back.to
  range.value = back.range
  focusOn('cc-chart')
}

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const splitRows = (list: CommandCenter['channels'], previousTotal: number): RankedRow[] => {
  const total = list.reduce((sum, s) => sum + s.revenue, 0)
  return list
    .filter((s) => s.revenue > 0)
    .map((s) => ({
      key: s.key,
      name: s.name || CHANNEL[s.key] || s.key,
      value: s.revenue,
      valueText: money(s.revenue),
      detail: `${share(s.revenue, total)}% of net sales${previousTotal > 0 ? ` · was ${share(s.previous_revenue, previousTotal)}%` : ''} · ${count(s.orders)} ${s.orders === 1 ? 'order' : 'orders'}`,
    }))
}
const channelRows = computed(() => (data.value ? splitRows(data.value.channels, data.value.previous.revenue) : []))
// The rows come from the orders: an outlet deleted since, or orders with no outlet, cannot be looked at alone.
const outletRows = computed(() => {
  const c = data.value
  return c ? splitRows(c.outlet_sales, c.previous.revenue).map((r) => ({ ...r, fixed: !c.outlets.some((o) => o.id === r.key) })) : []
})
const showOutlets = computed(() => !!data.value && !data.value.outlet_id && outletRows.value.length > 1)
const bestSellers = computed(() => data.value?.top_items.slice(0, 5) ?? [])
// Up to four outlets share one line on a wide screen; more than that would cut every name short, so they wrap.
const oneLine = computed(() => (data.value?.outlets.length ?? 0) <= 4)

// ------------------------------------------------------------------------------------------------------------ alerts

const LEVEL = {
  critical: { label: 'Urgent', icon: OctagonAlert, box: 'bg-red-50 ring-red-200', tint: 'text-red-700' },
  warning: { label: 'Check', icon: TriangleAlert, box: 'bg-amber-50 ring-amber-200', tint: 'text-amber-800' },
  info: { label: 'Note', icon: Info, box: 'bg-white ring-slate-200', tint: 'text-slate-700' },
}
// A level this page has no look for yet is shown as one to check.
const levelOf = (a: InsightAlert) => LEVEL[a.level] ?? LEVEL.warning
// A note is for knowing, not for doing: with nothing above a note, the page says nothing needs attention and lists them.
const calm = computed(() => !!data.value && data.value.alerts.every((a) => a.level === 'info'))
// The alerts are read for the outlet in view: with one picked, the page says whose they are.
const atOutlet = computed(() => (data.value?.outlet_id ? ` at ${outletName.value}` : ''))
// One alert alone takes the row as a slim bar; two share the row; from three they are cards in columns.
const oneAlert = computed(() => data.value?.alerts.length === 1)
// A look that turns the quiet line into alerts, or back, takes away the link the keyboard was on: it goes to what came.
const attention = ref<HTMLElement>()
watch(calm, (quiet) => {
  if (attention.value?.contains(document.activeElement)) focusOn(quiet ? 'cc-calm' : 'cc-alerts')
})
// "Try again" goes when the figures come: the keyboard goes to the top of what came, unless the person moved it meanwhile.
const tryAgain = async (e: Event) => {
  const button = e.currentTarget
  await load()
  if (data.value && [button, document.body].includes(document.activeElement)) focusOn(calm.value ? 'cc-calm' : 'cc-alerts')
}
// Where to go about an alert, if the person may open it.
const alertLink = (a: InsightAlert) => {
  switch (a.kind) {
    case 'orders_waiting':
    case 'pos_offline':
      return can('activity_log') ? { to: '/logs/pos', label: 'Open the POS log' } : null
    case 'on_hold':
      return can('create_business') ? { to: '/business', label: 'Open Businesses' } : null
    case 'payments_failed':
      if (can('read_customer')) return { to: `/crm/transactions?list=failed&from=${today.value}&to=${today.value}`, label: 'See the failed payments' }
      return can('read_finance_transaction') ? { to: '/finance/transaction', label: 'Open Transactions' } : null
  }
  return null
}

// -------------------------------------------------------------------------------------------------- export and print

const exportCsv = () => {
  const c = data.value
  if (!c) return
  const slug = c.outlet_id ? `-${slugOf(outletName.value)}` : ''
  downloadText(`sante-command-center-${c.from}-to-${c.to}${slug}.csv`, commandCenterCsv(c, outletName.value))
}
// The print window holds the page still while it is open: let the menu close first.
const print = () => setTimeout(() => window.print(), 150)

// ------------------------------------------------------------------------------- without sales: every page, as buttons

const groups = computed(() =>
  buildSidebarSections(can)
    .filter((section) => section.title)
    .map((section) => ({
      title: section.title as string,
      pages: section.items.flatMap((item) => item.submenu ?? [item]),
    })))

// One colour per group, so a page can be found by its colour as well as by its name.
const tints: Record<string, string> = {
  'Store': 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100',
  'Sales & Promotions': 'bg-amber-50 text-amber-700 group-hover:bg-amber-100',
  'Mobile App': 'bg-sky-50 text-sky-700 group-hover:bg-sky-100',
  'People': 'bg-violet-50 text-violet-700 group-hover:bg-violet-100',
  'Settings': 'bg-slate-100 text-slate-700 group-hover:bg-slate-200',
}

// ---------------------------------------------------------------------------------------------------------- VIP code

// One code for one customer.
const vipCode = ref('')
const makingVip = ref(false)
const makeVipCode = async () => {
  if (!businessId.value || makingVip.value) return
  makingVip.value = true
  try {
    vipCode.value = (await generateVipCode(businessId.value)).code
  } catch (error: any) {
    toast({ title: 'No code was made', description: error?.data?.message || error?.message || 'Try again in a moment.', variant: 'destructive' })
  } finally {
    makingVip.value = false
  }
}
const copyVipCode = async () => {
  try {
    await navigator.clipboard.writeText(vipCode.value)
    toast({ title: 'Copied', description: vipCode.value, variant: 'success' })
  } catch {
    toast({ title: 'Not copied', description: 'Select the code and copy it by hand.', variant: 'destructive' })
  }
}

// ------------------------------------------------------------------------------------------------------------- looks

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50'
const pill = `h-11 rounded-full border-0 bg-white text-sm text-slate-900 shadow-sm ring-1 ring-slate-900/10 ${ring}`
const round = `inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/10 transition-colors duration-200 hover:bg-slate-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 motion-reduce:transition-none ${ring}`
const chip = `inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-left text-sm font-semibold leading-snug transition-colors duration-200 motion-reduce:transition-none ${ring}`
const chipOn = 'bg-slate-900 text-white'
const chipOff = 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/10 hover:bg-slate-100'
const link = 'inline-flex min-h-[44px] items-center gap-1 rounded text-sm font-semibold text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
// The menu's own mark for the item the keyboard is on is a fill too faint to see: a ring as on every other control.
const menuItem = 'min-h-[44px] cursor-pointer focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600'
</script>

<template>
  <div id="command-center" class="app-page">
    <header class="flex flex-col gap-x-6 gap-y-3 xl:flex-row xl:items-start xl:justify-between">
      <div class="min-w-0">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{{ firstName ? `${greeting}, ${firstName}` : greeting }}</h1>
        <p v-if="!seesSales" class="mt-1 text-base text-slate-600">What do you want to do?</p>
        <p v-else-if="data" class="mt-1 break-words text-sm text-slate-600">
          <span aria-live="polite" aria-atomic="true">
            <span class="font-semibold text-slate-900">{{ periodLabel(data.from, data.to) }}</span>
            · {{ outletName }} · compared with {{ compared }}</span><span class="hidden print:inline"> · checked at {{ checkedAt }}</span>
        </p>
        <p v-else class="mt-1 text-sm text-slate-600">How the business is doing, and what needs you now.</p>
      </div>

      <!-- What the page is about: the days. Everything below follows them and the outlet. Beside the greeting on a wide
           screen, where the line of days gives way to it; under the greeting on a narrow one. -->
      <div v-if="seesSales" class="no-print flex flex-wrap items-center gap-2 xl:max-w-[62%] xl:shrink-0 xl:justify-end">
        <div class="relative">
          <label for="cc-days" class="sr-only">Days</label>
          <CalendarDays class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
          <select id="cc-days" v-model="rangeChoice" :class="[pill, 'cursor-pointer appearance-none pl-10 pr-9 font-semibold']">
            <option v-for="r in RANGES" :key="r.key" :value="r.key">{{ r.label }}</option>
            <option value="custom">Pick days…</option>
          </select>
          <ChevronDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
        </div>
        <template v-if="range === 'custom'">
          <label for="cc-from" class="text-sm font-medium text-slate-700">From</label>
          <input id="cc-from" v-model="customFrom" type="date" :max="today" :class="[pill, 'px-4']" />
          <label for="cc-to" class="text-sm font-medium text-slate-700">to</label>
          <input id="cc-to" v-model="customTo" type="date" :max="today" :class="[pill, 'px-4']" />
        </template>
        <!-- The time the figures were read sits on the button that reads them again. While it reads it is off, not
             disabled: a disabled button would drop the keyboard to the top of the page. -->
        <button
          type="button"
          :class="[round, checkedAt ? 'gap-2 px-4 text-sm font-semibold tabular-nums' : 'w-11']"
          :aria-disabled="loading"
          :aria-label="checkedAt ? `Refresh the figures, checked at ${checkedAt}` : 'Refresh the figures'"
          :title="checkedAt ? `Checked at ${checkedAt}. Press to check again.` : 'Refresh the figures'"
          @click="refresh"
        >
          <RefreshCw class="h-4 w-4" :class="loading ? 'animate-spin motion-reduce:animate-none' : ''" aria-hidden="true" />
          <span v-if="checkedAt">{{ checkedAt }}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button type="button" :class="[round, 'w-11']" aria-label="Download or print" title="Download or print">
              <Ellipsis class="h-4 w-4" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="min-w-[12rem] motion-reduce:!animate-none">
            <DropdownMenuItem :disabled="!data" :class="menuItem" @select="exportCsv">
              <Download aria-hidden="true" />
              Download CSV
            </DropdownMenuItem>
            <DropdownMenuItem :disabled="!data" :class="menuItem" @select="print">
              <Printer aria-hidden="true" />
              Print
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>

    <template v-if="seesSales">
      <p v-if="rangeProblem" role="alert" class="text-sm font-medium text-red-700">{{ rangeProblem }}</p>

      <div v-if="error && !data" class="home-card flex flex-col items-start gap-3 p-5" role="alert">
        <p class="text-base font-semibold text-slate-900">The figures did not load</p>
        <p class="text-sm text-slate-600">{{ error }}</p>
        <button type="button" class="btn-outline" @click="tryAgain">Try again</button>
      </div>

      <!-- Days that were refused are not being loaded: only their message shows. -->
      <div v-else-if="!data" v-show="!rangeProblem" class="flex flex-col gap-4" aria-busy="true" aria-label="Loading the figures">
        <Skeleton class="h-11 w-full rounded-full sm:w-80" />
        <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div class="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-5">
            <Skeleton v-for="i in 4" :key="i" class="h-36 rounded-2xl sm:h-40" />
          </div>
          <Skeleton class="h-96 rounded-2xl xl:col-span-7" />
        </div>
      </div>

      <div v-else class="flex flex-col gap-4 transition-opacity duration-200 motion-reduce:transition-none" :class="loading && !quietly ? 'opacity-60' : ''" :aria-busy="loading && !quietly">
        <p v-if="error" role="alert" class="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          These figures could not be refreshed ({{ error }}). They are from {{ checkedAt }}.
        </p>

        <!-- What needs someone comes first: it is about now, whatever days are picked. With nothing to do, one quiet line,
             and under it anything that is only worth knowing. Both shapes are one live region, so an alert that comes
             between two looks is said aloud; the minutes in a card's second line change at every look and stay out of it. -->
        <div ref="attention" aria-live="polite">
          <div v-if="calm">
            <p id="cc-calm" tabindex="-1" class="flex items-start gap-2 text-sm font-medium text-emerald-800 focus:outline-none">
              <CheckCircle2 class="h-5 w-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0 break-words">Nothing needs attention{{ atOutlet }} right now. Checked every 2 minutes.</span>
            </p>
            <ul v-if="data.alerts.length" aria-label="Notes about now">
              <li v-for="a in data.alerts" :key="`${a.kind}-${a.outlet_id ?? ''}`" class="flex items-start gap-2 text-sm text-slate-700">
                <Info class="mt-3 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
                <span class="flex min-w-0 flex-wrap items-baseline gap-x-3">
                  <span class="min-w-0 break-words pt-3"><span class="font-semibold text-slate-900">Note:</span> {{ a.title }}. {{ a.detail }}</span>
                  <NuxtLink v-if="alertLink(a)" :to="alertLink(a)!.to" :class="[link, 'no-print']">
                    {{ alertLink(a)!.label }}
                    <ChevronRight class="h-4 w-4" aria-hidden="true" />
                  </NuxtLink>
                </span>
              </li>
            </ul>
          </div>
          <section v-else aria-labelledby="cc-alerts">
            <div class="flex flex-wrap items-baseline gap-x-3">
              <h2 id="cc-alerts" tabindex="-1" class="min-w-0 break-words text-base font-semibold text-slate-900 focus:outline-none">Needs attention now{{ atOutlet }}</h2>
              <p class="text-sm text-slate-600">About now, whatever days are picked. Checked every 2 minutes.</p>
            </div>
            <ul class="mt-2 grid grid-cols-1 gap-3" :class="[oneAlert ? '' : 'md:grid-cols-2', data.alerts.length > 2 ? 'xl:grid-cols-3' : '']">
              <!-- Keyed by what the alert is about, not its place: one that comes before it does not make it new. -->
              <li v-for="a in data.alerts" :key="`${a.kind}-${a.outlet_id ?? ''}`" class="flex gap-3 rounded-2xl p-4 ring-1 ring-inset" :class="levelOf(a).box">
                <component :is="levelOf(a).icon" class="mt-0.5 h-5 w-5 shrink-0" :class="levelOf(a).tint" aria-hidden="true" />
                <!-- One alert alone is a slim bar: on a wide screen its link sits at the end of the row. -->
                <div class="min-w-0 flex-1" :class="oneAlert ? 'lg:flex lg:items-center lg:justify-between lg:gap-6' : ''">
                  <div class="min-w-0">
                    <p class="break-words text-sm font-semibold text-slate-900"><span :class="levelOf(a).tint">{{ levelOf(a).label }}:</span> {{ a.title }}</p>
                    <p class="text-sm text-slate-700" aria-live="off">{{ a.detail }}</p>
                  </div>
                  <NuxtLink v-if="alertLink(a)" :to="alertLink(a)!.to" :class="[link, 'no-print', oneAlert ? 'lg:shrink-0' : '']">
                    {{ alertLink(a)!.label }}
                    <ChevronRight class="h-4 w-4" aria-hidden="true" />
                  </NuxtLink>
                </div>
              </li>
            </ul>
          </section>
        </div>

        <!-- The outlet: one press narrows every figure below to it, a second press shows every outlet again. On a phone it
             is one list to pick from, which shows each name whole; on a wide screen the names share one line and give way
             evenly when it is full; between the two they wrap whole. -->
        <div class="no-print relative sm:hidden">
          <label for="cc-outlet" class="sr-only">Outlet</label>
          <Store class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
          <select id="cc-outlet" v-model="outletId" :class="[pill, 'w-full cursor-pointer appearance-none truncate pl-10 pr-9 font-semibold']">
            <option value="">All outlets</option>
            <option v-for="o in data.outlets" :key="o.id" :value="o.id">
              {{ o.name }}{{ o.status === 'on-hold' ? ' (on hold)' : o.status === 'closed' ? ' (closed)' : '' }}
            </option>
          </select>
          <ChevronDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
        </div>
        <div class="no-print hidden min-w-0 flex-wrap gap-2 sm:flex" :class="oneLine ? 'xl:flex-nowrap' : ''" role="group" aria-label="Outlet">
          <button type="button" :aria-pressed="!outletId" :class="[chip, 'shrink-0', !outletId ? chipOn : chipOff]" @click="outletId = ''">All outlets</button>
          <button
            v-for="o in data.outlets"
            :key="o.id"
            type="button"
            :aria-pressed="outletId === o.id"
            :class="[chip, 'min-w-0 max-w-full', outletId === o.id ? chipOn : chipOff]"
            :title="o.name"
            @click="outletId = outletId === o.id ? '' : o.id"
          >
            <span class="min-w-0 break-words" :class="oneLine ? 'xl:truncate' : ''">{{ o.name }}</span>
            <span v-if="o.status !== 'open'" class="ml-1 shrink-0 font-normal">({{ o.status === 'on-hold' ? 'on hold' : o.status }})</span>
          </button>
        </div>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section class="xl:col-span-5" aria-labelledby="cc-figures">
            <h2 id="cc-figures" class="sr-only">Sales figures. Pick one to put it on the chart.</h2>
            <ul class="grid h-full auto-rows-fr grid-cols-2 gap-3 sm:gap-4">
              <li v-for="f in sales" :key="f.key">
                <FigureCard
                  :label="MEASURE[f.key].name"
                  :value="f.value"
                  :icon="f.icon"
                  :delta="f.delta"
                  :before="f.before"
                  :chartable="chartable(f.key)"
                  :selected="charted === f.key"
                  @select="measure = f.key"
                />
              </li>
            </ul>
          </section>

          <section class="home-card flex min-w-0 flex-col p-4 sm:p-5 xl:col-span-7" aria-labelledby="cc-chart">
            <div class="flex flex-col gap-x-4 sm:flex-row sm:items-start sm:justify-between">
              <div class="min-w-0">
                <h2 id="cc-chart" tabindex="-1" aria-live="polite" class="scroll-mt-20 text-base font-semibold text-slate-900 focus:outline-none">{{ MEASURE[charted].name }} by {{ oneDay ? 'hour' : 'day' }}</h2>
                <p class="text-sm text-slate-600">{{ MEASURE[charted].help }}</p>
              </div>
              <NuxtLink v-if="chartLink" :to="chartLink.to" :class="[link, 'no-print shrink-0 whitespace-nowrap sm:-mt-2.5']">
                {{ chartLink.label }}
                <ChevronRight class="h-4 w-4" aria-hidden="true" />
              </NuxtLink>
            </div>
            <DailyChart
              v-if="chart && plotted"
              :labels="chart.labels"
              :titles="chart.titles"
              :current="chart.current"
              :previous="chart.previous"
              :previous-titles="chart.previousTitles"
              :name="chart.previous ? 'These days' : MEASURE[charted].name"
              :format="MEASURE[charted].format"
              :axis="MEASURE[charted].axis"
              :height="220"
              :pickable="!oneDay && !stale"
              @pick="openDay"
            />
            <p v-else class="flex h-[220px] items-center justify-center text-sm text-slate-600">Nothing to chart for these days.</p>
            <div class="no-print mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <p class="min-w-0 flex-1 basis-64 text-sm text-slate-600">
                {{
                  oneDay
                    ? 'Each hour of the day, in Malaysia time. App customers, gross profit and food cost are not recorded by the hour.'
                    : plotted
                      ? 'Pick a figure to chart it. Pick a day on the chart, or in the table, to see it by the hour.'
                      : 'Pick a figure to chart it.'
                }}
              </p>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button v-if="cameFrom" type="button" :class="link" @click="closeDay">
                  <ArrowLeft class="h-4 w-4" aria-hidden="true" />
                  Back to {{ cameFrom.label }}
                </button>
                <button type="button" :class="link" :aria-expanded="showTable" aria-controls="cc-table" @click="showTable = !showTable">
                  {{ showTable ? 'Hide the table' : 'Show as a table' }}
                  <ChevronDown class="h-4 w-4 transition-transform duration-200 motion-reduce:transition-none" :class="showTable ? 'rotate-180' : ''" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>
        </div>

        <section v-show="showTable" id="cc-table" class="no-print home-card min-w-0 p-4 sm:p-5" aria-labelledby="cc-table-title">
          <h2 id="cc-table-title" class="text-base font-semibold text-slate-900">{{ MEASURE[charted].name }} by {{ oneDay ? 'hour' : 'day' }}, as a table</h2>
          <p v-if="(chart?.titles.length ?? 0) > 7" class="text-sm text-slate-600">{{ chart!.titles.length }} {{ oneDay ? 'hours' : 'days' }}. Scroll the table to see them all.</p>
          <!-- The section already carries this name as a region: the box inside it is a group, so it is not listed twice.
               Its line at the foot says the rows go on; its padding at the top keeps a row reached by keyboard clear of
               the heading row, which stays in place. -->
          <div class="mt-2 max-h-96 scroll-pt-20 overflow-auto rounded border-b border-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" tabindex="0" role="group" aria-labelledby="cc-table-title">
            <table class="w-full text-sm">
              <thead class="sticky top-0 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th scope="col" class="px-2 py-2 font-medium sm:px-3">{{ oneDay ? 'Hour' : 'Day' }}</th>
                  <th scope="col" class="px-2 py-2 text-right font-medium sm:px-3">{{ MEASURE[charted].name }}</th>
                  <template v-if="chart?.previous">
                    <th scope="col" class="hidden px-3 py-2 font-medium sm:table-cell">Earlier day</th>
                    <th scope="col" class="hidden px-3 py-2 text-right font-medium sm:table-cell">{{ MEASURE[charted].name }} then</th>
                  </template>
                  <th v-if="!oneDay" scope="col" class="px-2 py-2 sm:px-3"><span class="sr-only">See the day by the hour</span></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                <!-- A phone has room for three columns: the day in short, and the earlier amount under this one. -->
                <tr v-for="(title, i) in chart?.titles ?? []" :key="title">
                  <td class="whitespace-nowrap px-2 py-1.5 text-slate-900 sm:px-3"><span class="sm:hidden">{{ chart!.labels[i] }}</span><span class="hidden sm:inline">{{ title }}</span></td>
                  <td class="whitespace-nowrap px-2 py-1.5 text-right text-slate-900 sm:px-3">
                    {{ said(chart!.current[i]) }}
                    <span v-if="chart?.previous" class="block text-xs text-slate-600 sm:hidden">Was {{ said(chart.previous[i]) }}</span>
                  </td>
                  <template v-if="chart?.previous">
                    <td class="hidden whitespace-nowrap px-3 py-1.5 text-slate-600 sm:table-cell">{{ chart.previousTitles?.[i] }}</td>
                    <td class="hidden whitespace-nowrap px-3 py-1.5 text-right text-slate-600 sm:table-cell">{{ said(chart.previous[i]) }}</td>
                  </template>
                  <td v-if="!oneDay" class="px-2 py-0 text-right sm:px-3">
                    <button
                      type="button"
                      :class="[link, 'whitespace-nowrap aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:no-underline']"
                      :aria-label="`By hour, ${title}`"
                      :aria-disabled="stale"
                      @click="openDay(i)"
                    >
                      By hour
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section v-if="profit" class="home-card flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby="cc-profit">
            <div class="flex flex-wrap items-baseline gap-x-3">
              <h2 id="cc-profit" class="text-base font-semibold text-slate-900">Profit and cost</h2>
              <p v-if="chartable('gross')" class="no-print text-sm text-slate-600">Pick gross profit or food cost to put it on the chart.</p>
            </div>
            <ul class="mt-1 flex flex-col gap-1">
              <li v-for="r in profit.rows" :key="r.key">
                <component
                  :is="r.measure && chartable(r.measure) ? 'button' : 'div'"
                  :type="r.measure && chartable(r.measure) ? 'button' : undefined"
                  :aria-pressed="r.measure && chartable(r.measure) ? charted === r.measure : undefined"
                  class="-mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-200 motion-reduce:transition-none"
                  :class="[
                    r.measure && charted === r.measure ? 'bg-[#00804A] text-white' : '',
                    r.measure && chartable(r.measure) ? `cursor-pointer ${ring}` : '',
                    r.measure && chartable(r.measure) && charted !== r.measure ? 'hover:bg-slate-50' : '',
                  ]"
                  @click="r.measure && chartable(r.measure) && chartIt(r.measure)"
                >
                  <span class="min-w-0">
                    <span class="block text-sm font-medium" :class="r.measure && charted === r.measure ? 'text-emerald-50' : 'text-slate-600'">{{ r.label }}</span>
                    <span v-if="r.before" class="block text-xs" :class="r.measure && charted === r.measure ? 'text-emerald-50' : 'text-slate-500'">{{ r.before }}</span>
                    <span v-if="r.note" class="mt-0.5 flex items-start gap-1 text-xs text-amber-800">
                      <TriangleAlert class="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{{ r.note }}</span>
                    </span>
                  </span>
                  <span class="flex shrink-0 flex-col items-end gap-1">
                    <span class="text-base font-semibold tabular-nums sm:text-lg" :class="r.measure && charted === r.measure ? 'text-white' : 'text-slate-900'">{{ r.value }}</span>
                    <DeltaChip v-if="r.delta" :delta="r.delta" :on="!!r.measure && charted === r.measure" />
                  </span>
                </component>
              </li>
            </ul>
            <p class="mt-2 text-xs text-slate-600">{{ profit.about }}</p>
            <p v-if="profit.note" class="mt-1.5 flex items-start gap-1.5 text-xs text-amber-800">
              <TriangleAlert class="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{{ profit.note }}</span>
            </p>
            <NuxtLink v-if="can('read_finance_full_report')" to="/finance/full-report" :class="[link, 'no-print mt-auto self-start pt-1']">
              Open the Full Report
              <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
          </section>

          <section class="home-card flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby="cc-items">
            <h2 id="cc-items" class="text-base font-semibold text-slate-900">Best sellers</h2>
            <p class="text-sm text-slate-600">By sales, with each one's share of item sales.</p>
            <ol v-if="bestSellers.length" class="mt-2 flex flex-col divide-y divide-slate-100">
              <li v-for="item in bestSellers" :key="item.product_id" class="flex items-center gap-3 py-2.5">
                <img v-if="item.image_url" :src="item.image_url" alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-xl bg-slate-100 object-cover" />
                <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-800" aria-hidden="true">{{ item.name.slice(0, 1) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="break-words text-sm font-medium text-slate-900">{{ item.name }}</p>
                  <p class="text-xs text-slate-500">{{ count(item.quantity) }} sold · {{ Math.round(item.share * 100) }}% of item sales</p>
                </div>
                <p class="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{{ money(item.sales) }}</p>
              </li>
            </ol>
            <p v-else class="mt-3 text-sm text-slate-600">Nothing was sold in these days.</p>
            <!-- Product Sales reads its address the way Home does: it opens on the days and the outlet in view here. -->
            <NuxtLink :to="{ path: '/finance/product-sales', query: kept }" :class="[link, 'no-print mt-auto self-start pt-1']">
              Open Product Sales
              <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
          </section>

        </div>

        <section class="home-card min-w-0 p-4 sm:p-5" aria-labelledby="cc-split">
          <h2 id="cc-split" tabindex="-1" class="text-base font-semibold text-slate-900 focus:outline-none">Where sales came from</h2>
          <p class="text-sm text-slate-600">Each one's share of the net sales of these days.</p>
          <div class="mt-3 grid grid-cols-1 gap-x-10 gap-y-4" :class="showOutlets || data.outlet_id ? 'md:grid-cols-2' : ''">
            <div v-if="showOutlets" class="min-w-0">
              <h3 class="text-sm font-semibold text-slate-700">By outlet <span class="no-print font-normal text-slate-600">· pick one to see only its figures</span></h3>
              <RankedBars class="mt-1" :rows="outletRows" label="Net sales by outlet" stacked pickable @pick="outletId = $event; focusOn('cc-split')" />
            </div>
            <!-- With one outlet picked the card keeps its shape, and the way back is where the outlet was picked. -->
            <div v-else-if="data.outlet_id" class="min-w-0">
              <h3 class="text-sm font-semibold text-slate-700">By outlet</h3>
              <p class="mt-2 break-words text-sm text-slate-600">Only {{ outletName }} is in these figures.</p>
              <button type="button" :class="[link, 'no-print']" @click="outletId = ''; focusOn('cc-split')">Show all outlets</button>
            </div>
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-slate-700">By channel</h3>
              <RankedBars v-if="channelRows.length" class="mt-1" :rows="channelRows" label="Net sales by channel" stacked />
              <p v-else class="mt-2 text-sm text-slate-600">No sales in these days.</p>
            </div>
          </div>
        </section>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <LatestOrders class="xl:col-span-2" :orders="data.recent" :can-open="can('read_finance_transaction')" :view="`${data.from}|${data.to}|${data.outlet_id}`" />
          <section class="home-card min-w-0 p-4 sm:p-5" aria-labelledby="cc-summary">
            <h2 id="cc-summary" class="text-base font-semibold text-slate-900">In short</h2>
            <p class="text-sm text-slate-600">Worked out from the figures on this page by fixed rules. Nothing here is a forecast.</p>
            <ul class="mt-3 flex flex-col gap-2.5">
              <li v-for="line in data.summary" :key="line" class="flex gap-2.5 text-sm text-slate-800">
                <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00A859]" aria-hidden="true" />
                <span>{{ line }}</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>

    <!-- Without the permission to see sales: every page this person may open, as big buttons. -->
    <template v-else>
      <section v-for="group in groups" :key="group.title" :aria-labelledby="`group-${group.title}`" class="mt-2">
        <h2 :id="`group-${group.title}`" class="text-sm font-semibold uppercase tracking-wide text-slate-500">{{ group.title }}</h2>
        <ul class="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <li v-for="page in group.pages" :key="page.path">
            <NuxtLink
              :to="page.path"
              class="group flex h-full min-h-[84px] items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors duration-200 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
            >
              <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 motion-reduce:transition-none" :class="tints[group.title] ?? tints.Settings">
                <component :is="menuIcons[page.icon]" class="h-6 w-6" aria-hidden="true" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-base font-semibold text-slate-900">{{ page.title }}</span>
                <span v-if="page.hint" class="block text-sm text-slate-600">{{ page.hint }}</span>
              </span>
              <ChevronRight class="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
      </section>
    </template>

    <section
      class="no-print mt-2 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      :class="seesSales ? 'home-card' : 'app-card'"
      aria-labelledby="vip-title"
    >
      <div class="flex items-center gap-4">
        <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Ticket class="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h2 id="vip-title" class="text-base font-semibold text-slate-900">VIP code</h2>
          <p class="text-sm text-slate-600">Makes one code for one customer. It gives that customer 5% off every order, for good.</p>
        </div>
      </div>
      <div class="flex flex-col items-stretch gap-2 sm:items-end">
        <button type="button" class="btn-outline" :disabled="makingVip" @click="makeVipCode">
          <LoaderCircle v-if="makingVip" class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {{ makingVip ? 'Making the code...' : 'Make a VIP code' }}
        </button>
        <div v-if="vipCode" class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-3 pr-1" role="status">
          <span class="select-all font-mono text-lg font-bold tracking-wider text-slate-900">{{ vipCode }}</span>
          <button type="button" class="inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="copyVipCode">
            <Copy class="h-4 w-4" aria-hidden="true" />
            Copy
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
/* Print the Command Center alone: no menu, no buttons, each card kept whole on a page. */
@media print {
  body * {
    visibility: hidden !important;
  }
  #command-center,
  #command-center * {
    visibility: visible !important;
  }
  #command-center {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    padding: 0;
  }
  #command-center .no-print {
    display: none !important;
  }
  #command-center section,
  #command-center li {
    break-inside: avoid;
  }
  /* A heading stays with what it heads. */
  #command-center h2,
  #command-center h3 {
    break-after: avoid;
  }
  /* A wide soft shadow prints as a grey slab: a thin edge instead. */
  #command-center .home-card,
  #command-center .home-card-on {
    box-shadow: 0 0 0 1px #e2e8f0 !important;
  }
  /* The chart keeps the size it was drawn at on screen: let it shrink to the paper (see fitChart). */
  #command-center .apexcharts-canvas,
  #command-center .apexcharts-canvas > svg {
    max-width: 100% !important;
    height: auto !important;
  }
  #command-center,
  #command-center * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
