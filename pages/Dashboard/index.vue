<script setup lang="ts">
// Home. For someone who may see sales it is the Command Center: how the business did over some days against the days
// before, where the money came from, what sold, the last orders, and what needs someone now. Every figure comes from
// what SANTE records; what it does not record is said to be missing, never filled in. Anyone else gets every page
// they may open, as big buttons. Everyone gets the VIP code.
import {
  CheckCircle2, ChevronRight, Copy, Download, Info, LoaderCircle, OctagonAlert, Printer, RefreshCw, Ticket, TriangleAlert,
} from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import StatTile from '@/components/custom/insights/StatTile.vue'
import RankedBars from '@/components/custom/insights/RankedBars.vue'
import DailyChart from '@/components/custom/insights/DailyChart.vue'
import { buildSidebarSections } from '~/utils/sidebarMenu'
import { menuIcons } from '~/utils/menuIcons'
import { useToast } from '~/components/ui/toast/use-toast'
import {
  CHANNEL, MAX_DAYS, ORDER_STATE, ORDER_TYPE, RANGES, addDays, changeOf, commandCenterCsv, count, dayLabel, dayLong, daysBetween,
  downloadText, hourLabel, isDay, malaysiaToday, money, moneyShort, percent, periodLabel, pointsOf, rangeDays, type RangeKey,
} from '~/utils/insights'
import type { CommandCenter, InsightAlert, RankedRow } from '@/types/insights'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Home` })

// The layout has loaded who is signed in before any page is drawn.
const profileStore = useMyProfileStore()
const { generateVipCode } = useUsers()
const { getCommandCenter } = useInsights()
const { toast } = useToast()
const route = useRoute()
const router = useRouter()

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

// ------------------------------------------------------------------------------------------------- days and outlet

// The address keeps the view, so a link or a refresh shows the same days and outlet.
const asked = (key: string) => {
  const value = route.query[key]
  return String((Array.isArray(value) ? value[0] : value) ?? '')
}
const today = ref(malaysiaToday())
const askedRange = asked('range') as RangeKey
const range = ref<RangeKey>(
  RANGES.some((r) => r.key === askedRange) ? askedRange : isDay(asked('from')) && isDay(asked('to')) ? 'custom' : '30d',
)
const customFrom = ref(isDay(asked('from')) ? asked('from') : addDays(today.value, -29))
const customTo = ref(isDay(asked('to')) ? asked('to') : today.value)
const outletId = ref(asked('outlet'))

const days = computed(() => (range.value === 'custom' ? { from: customFrom.value, to: customTo.value } : rangeDays(range.value, today.value)))
const rangeProblem = computed(() => {
  if (range.value !== 'custom') return ''
  if (!isDay(customFrom.value) || !isDay(customTo.value)) return 'Pick a first and a last day.'
  if (customFrom.value > customTo.value) return 'The first day must not be after the last day.'
  if (daysBetween(customFrom.value, customTo.value) > MAX_DAYS) return `Pick at most ${MAX_DAYS} days.`
  return ''
})
const pickCustom = () => {
  customFrom.value = days.value.from
  customTo.value = days.value.to
  range.value = 'custom'
}

const remember = () =>
  router.replace({
    path: route.path,
    query: {
      ...(range.value !== '30d' && { range: range.value }),
      ...(range.value === 'custom' && { from: customFrom.value, to: customTo.value }),
      ...(outletId.value && { outlet: outletId.value }),
    },
  })

// ---------------------------------------------------------------------------------------------------------- loading

const data = ref<CommandCenter | null>(null)
const loading = ref(false)
const error = ref('')

// Only the newest request may fill the page: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  if (!seesSales.value || rangeProblem.value) return
  const mine = ++request
  loading.value = true
  try {
    const res = await getCommandCenter({ from: days.value.from, to: days.value.to, outlet_id: outletId.value || undefined })
    if (mine !== request) return
    data.value = res
    error.value = ''
  } catch (e: any) {
    if (mine !== request) return
    // An outlet from an old link that is gone, or not this business's: show every outlet instead.
    if (outletId.value && (e?.statusCode === 404 || e?.data?.code === 'not_found')) {
      outletId.value = ''
      return
    }
    error.value = crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}

watch([() => days.value.from, () => days.value.to, outletId, rangeProblem], () => {
  if (rangeProblem.value) return
  remember()
  load()
})

// What needs someone changes by the minute: look again every two minutes while the page is in view. The quick ranges
// move on at midnight with it.
let ticker: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  ticker = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    today.value = malaysiaToday()
    load()
  }, 120_000)
})
onBeforeUnmount(() => {
  request++
  clearInterval(ticker)
})

// ------------------------------------------------------------------------------------------------------- the figures

const outletName = computed(() => data.value?.outlets.find((o) => o.id === data.value?.outlet_id)?.name ?? 'All outlets')
const oneDay = computed(() => data.value?.days === 1)
const checkedAt = computed(() =>
  data.value ? new Intl.DateTimeFormat('en-MY', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(data.value.checked_at)) : '',
)
const caption = computed(() => {
  const c = data.value
  if (!c) return ''
  const before = c.days === 1 ? 'the day before' : `the ${c.days} days before`
  return `${periodLabel(c.from, c.to)} · ${outletName.value} · compared with ${before}, ${periodLabel(c.previous_from, c.previous_to)}`
})

const tiles = computed(() => {
  const c = data.value
  if (!c) return []
  const cur = c.current
  const prev = c.previous
  const daily = c.daily
  const sold = cur.revenue > 0
  const costKnown = cur.cost_known_share > 0
  const costNote = !sold
    ? undefined
    : !costKnown
      ? 'No product sold has its ingredients and their prices set.'
      : cur.cost_known_share < 0.995
      ? `Ingredient cost is known for ${Math.round(cur.cost_known_share * 100)}% of item sales.`
      : undefined
  const fullReport = can('read_finance_full_report') ? '/finance/full-report' : undefined

  const list = [
    {
      key: 'revenue', label: 'Net sales', value: money(cur.revenue), delta: changeOf(cur.revenue, prev.revenue),
      before: `Was ${money(prev.revenue)}`, points: daily.map((d) => d.revenue), to: '/finance/overview',
      help: 'Orders that were completed and paid for, after discounts: the net sales of the Full Report.',
    },
    {
      key: 'orders', label: 'Orders', value: count(cur.orders), delta: changeOf(cur.orders, prev.orders),
      before: `Was ${count(prev.orders)}`, points: daily.map((d) => d.orders),
      to: can('read_finance_transaction') ? '/finance/transaction' : undefined,
      help: 'Orders that were completed and paid for.',
    },
    {
      key: 'average', label: 'Average order', value: money(cur.average_order),
      delta: prev.orders ? changeOf(cur.average_order, prev.average_order) : null,
      before: prev.orders ? `Was ${money(prev.average_order)}` : 'No orders before',
      points: daily.map((d) => (d.orders ? d.revenue / d.orders : null)),
      help: 'Net sales divided by the number of orders.',
    },
    {
      key: 'customers', label: 'App customers', value: count(cur.customers), delta: changeOf(cur.customers, prev.customers),
      before: `${count(cur.new_customers)} new · was ${count(prev.customers)}`, points: daily.map((d) => d.customers),
      to: can('read_customer') ? '/crm/customers' : undefined,
      help: 'Members who bought, in the app or with their account at the till. Walk-in customers leave no name, so they are not counted.',
    },
    {
      key: 'gross', label: 'Gross profit', value: costKnown || !sold ? money(cur.gross_profit) : 'Not known',
      delta: (costKnown || !sold) && prev.cost_known_share > 0 ? changeOf(cur.gross_profit, prev.gross_profit, true, true) : null,
      before: prev.cost_known_share > 0 ? `Was ${money(prev.gross_profit)}` : undefined, note: costNote,
      points: costKnown ? daily.map((d) => d.revenue - d.food_cost) : undefined, to: fullReport,
      help: 'Net sales less what the ingredients of the items sold cost.',
    },
    {
      key: 'food', label: 'Food cost',
      value: costKnown && cur.food_cost_percent !== null ? percent(cur.food_cost_percent) : sold ? 'Not known' : 'No sales',
      delta: costKnown && prev.cost_known_share > 0 ? pointsOf(cur.food_cost_percent, prev.food_cost_percent, false) : null,
      before: costKnown ? `${money(cur.food_cost)} of ingredients` : undefined, note: costNote,
      points: costKnown ? daily.map((d) => (d.revenue ? (d.food_cost / d.revenue) * 100 : null)) : undefined, to: fullReport,
      help: 'What the ingredients of the items sold cost, as a share of net sales. Lower is better.',
    },
  ]

  // Expenses include staff pay: only for someone who may open the Full Report, where they are listed.
  if (c.shows_expenses) {
    const labourKnown = (cur.labour_entries ?? 0) > 0
    list.push({
      key: 'labour', label: 'Staff pay', value: labourKnown && cur.labour_percent !== null ? percent(cur.labour_percent) : 'Not recorded',
      delta: labourKnown ? pointsOf(cur.labour_percent, prev.labour_percent, false) : null,
      before: labourKnown ? `${money(cur.labour ?? 0)} paid` : undefined,
      note: labourKnown ? undefined : 'No staff pay was recorded as an expense for these days.',
      points: undefined, to: fullReport,
      help: 'Expenses recorded as Staff Salary or Part timer, as a share of net sales. A salary counts on the day it is entered. Lower is better.',
    })
    list.push({
      key: 'net', label: 'Net profit', value: cur.net_profit !== null ? money(cur.net_profit) : 'Not known',
      delta: cur.net_profit !== null && prev.net_profit !== null ? changeOf(cur.net_profit, prev.net_profit, true, true) : null,
      before: prev.net_profit !== null ? `Was ${money(prev.net_profit)}` : undefined,
      note: cur.net_profit === null ? 'No expenses were recorded for these days.' : costNote,
      points: undefined, to: fullReport,
      help: 'Gross profit less every expense the outlets recorded for these days.',
    })
  }
  return list
})

// The charts: by day, or by hour when the days are just one.
const chart = computed(() => {
  const c = data.value
  if (!c) return null
  if (c.days === 1) {
    const hours = Array.from({ length: 24 }, (_, h) => c.hours.find((x) => x.hour === h) ?? { hour: h, orders: 0, revenue: 0 })
    const labels = hours.map((h) => hourLabel(h.hour))
    return { labels, titles: hours.map((h) => `${hourLabel(h.hour)} to ${hourLabel(h.hour + 1)}`), revenue: hours.map((h) => h.revenue), orders: hours.map((h) => h.orders) }
  }
  return {
    labels: c.daily.map((d) => dayLabel(d.day)),
    titles: c.daily.map((d) => dayLong(d.day)),
    revenue: c.daily.map((d) => d.revenue),
    orders: c.daily.map((d) => d.orders),
    previousRevenue: c.previous_daily.map((d) => d.revenue),
    previousTitles: c.previous_daily.map((d) => dayLabel(d.day)),
  }
})
const axisCount = (v: number) => (Number.isInteger(v) ? count(v) : '')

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
const outletRows = computed(() => (data.value ? splitRows(data.value.outlet_sales, data.value.previous.revenue) : []))
const showOutlets = computed(() => !!data.value && !data.value.outlet_id && outletRows.value.length > 1)

// ------------------------------------------------------------------------------------------------------------ alerts

const LEVEL = {
  critical: { label: 'Urgent', icon: OctagonAlert, box: 'border-red-200 bg-red-50', tint: 'text-red-700' },
  warning: { label: 'Check', icon: TriangleAlert, box: 'border-amber-200 bg-amber-50', tint: 'text-amber-800' },
  info: { label: 'Note', icon: Info, box: 'border-slate-200 bg-slate-50', tint: 'text-slate-700' },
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

const orderLink = (id: string) => (can('read_finance_transaction') ? `/finance/transaction/details?id=${encodeURIComponent(id)}` : '')
const orderTime = (iso: string) =>
  new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(iso))

// -------------------------------------------------------------------------------------------------- export and print

const exportCsv = () => {
  const c = data.value
  if (!c) return
  const slug = c.outlet_id
    ? `-${outletName.value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
    : ''
  downloadText(`sante-command-center-${c.from}-to-${c.to}${slug}.csv`, commandCenterCsv(c, outletName.value))
}
const print = () => window.print()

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
</script>

<template>
  <div id="command-center" class="app-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">{{ firstName ? `Hello, ${firstName}` : 'Hello' }}</h1>
        <p class="mt-1 text-base text-slate-600">{{ seesSales ? 'How the business is doing, and what needs you now.' : 'What do you want to do?' }}</p>
      </div>
      <div v-if="seesSales && data" class="no-print flex items-center gap-3">
        <span class="text-sm text-slate-500">Checked at {{ checkedAt }}</span>
        <button type="button" class="btn-outline" :disabled="loading" @click="load">
          <RefreshCw class="h-4 w-4" :class="loading ? 'animate-spin motion-reduce:animate-none' : ''" aria-hidden="true" />
          Refresh
        </button>
      </div>
    </div>

    <template v-if="seesSales">
      <!-- What the page is about: the days and the outlet. Everything below follows them. -->
      <div class="no-print flex flex-wrap items-center gap-2">
        <div class="inline-flex flex-wrap gap-1 rounded-lg border border-slate-300 bg-white p-1 shadow-sm" role="group" aria-label="Days">
          <button
            v-for="r in RANGES"
            :key="r.key"
            type="button"
            :aria-pressed="range === r.key"
            class="min-h-[36px] rounded-md px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
            :class="range === r.key ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'"
            @click="range = r.key"
          >
            {{ r.label }}
          </button>
          <button
            type="button"
            :aria-pressed="range === 'custom'"
            class="min-h-[36px] rounded-md px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
            :class="range === 'custom' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'"
            @click="pickCustom"
          >
            Pick days
          </button>
        </div>
        <div v-if="range === 'custom'" class="flex flex-wrap items-center gap-2">
          <label for="cc-from" class="text-sm font-medium text-slate-700">From</label>
          <input id="cc-from" v-model="customFrom" type="date" :max="today" class="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" />
          <label for="cc-to" class="text-sm font-medium text-slate-700">to</label>
          <input id="cc-to" v-model="customTo" type="date" :max="today" class="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" />
        </div>
        <label for="cc-outlet" class="sr-only">Outlet</label>
        <select
          id="cc-outlet"
          v-model="outletId"
          class="h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <option value="">All outlets</option>
          <option v-for="o in data?.outlets ?? []" :key="o.id" :value="o.id">
            {{ o.name }}{{ o.status === 'on-hold' ? ' (on hold)' : o.status === 'closed' ? ' (closed)' : '' }}
          </option>
        </select>
        <div class="flex gap-2 sm:ml-auto">
          <button type="button" class="btn-outline" :disabled="!data" @click="exportCsv">
            <Download class="h-4 w-4" aria-hidden="true" />
            Download CSV
          </button>
          <button type="button" class="btn-outline" :disabled="!data" @click="print">
            <Printer class="h-4 w-4" aria-hidden="true" />
            Print
          </button>
        </div>
      </div>
      <p v-if="rangeProblem" role="alert" class="text-sm font-medium text-red-700">{{ rangeProblem }}</p>
      <p v-else-if="caption" class="-mt-1 text-sm text-slate-600">{{ caption }}</p>

      <div v-if="error && !data" class="app-card flex flex-col items-start gap-3 p-5" role="alert">
        <p class="text-base font-semibold text-slate-900">The figures did not load</p>
        <p class="text-sm text-slate-600">{{ error }}</p>
        <button type="button" class="btn-outline" @click="load">Try again</button>
      </div>

      <div v-else-if="!data" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading the figures">
        <Skeleton v-for="i in 8" :key="i" class="h-36 rounded-xl" />
      </div>

      <div v-else class="flex flex-col gap-4 transition-opacity duration-200 motion-reduce:transition-none" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <p v-if="error" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          These figures could not be refreshed ({{ error }}). They are from {{ checkedAt }}.
        </p>

        <section aria-labelledby="cc-figures">
          <h2 id="cc-figures" class="sr-only">Key figures</h2>
          <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <li v-for="t in tiles" :key="t.key">
              <StatTile :label="t.label" :value="t.value" :delta="t.delta" :before="t.before" :note="t.note" :help="t.help" :points="t.points" :to="t.to" />
            </li>
          </ul>
        </section>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <!-- What needs someone, then the summary: first on a phone and to a screen reader, on the right on a computer. -->
          <div class="flex min-w-0 flex-col gap-4 xl:order-last">
            <section class="app-card p-4" aria-labelledby="cc-alerts">
              <h2 id="cc-alerts" class="text-base font-semibold text-slate-900">Needs attention now</h2>
              <p class="text-sm text-slate-500">Whatever days are picked. Looked at again every 2 minutes.</p>
              <ul v-if="data.alerts.length" class="mt-3 flex flex-col gap-2">
                <li v-for="(a, i) in data.alerts" :key="`${a.kind}-${a.outlet_id ?? i}`" class="flex gap-3 rounded-lg border p-3" :class="LEVEL[a.level].box">
                  <component :is="LEVEL[a.level].icon" class="mt-0.5 h-5 w-5 shrink-0" :class="LEVEL[a.level].tint" aria-hidden="true" />
                  <div class="min-w-0">
                    <p class="text-xs font-semibold uppercase tracking-wide" :class="LEVEL[a.level].tint">{{ LEVEL[a.level].label }}</p>
                    <p class="text-sm font-semibold text-slate-900">{{ a.title }}</p>
                    <p class="text-sm text-slate-700">{{ a.detail }}</p>
                    <NuxtLink v-if="alertLink(a)" :to="alertLink(a)!.to" class="no-print mt-1 inline-flex min-h-[32px] items-center gap-1 text-sm font-semibold text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                      {{ alertLink(a)!.label }}
                      <ChevronRight class="h-4 w-4" aria-hidden="true" />
                    </NuxtLink>
                  </div>
                </li>
              </ul>
              <p v-else class="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900">
                <CheckCircle2 class="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                Nothing needs attention right now.
              </p>
            </section>
            <section class="app-card p-4 xl:flex-1" aria-labelledby="cc-summary">
              <h2 id="cc-summary" class="text-base font-semibold text-slate-900">In short</h2>
              <p class="text-sm text-slate-500">Worked out from the figures on this page by fixed rules. Nothing here is a forecast.</p>
              <ul class="mt-3 flex flex-col gap-2">
                <li v-for="line in data.summary" :key="line" class="flex gap-2 text-sm text-slate-800">
                  <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00A859]" aria-hidden="true" />
                  <span>{{ line }}</span>
                </li>
              </ul>
            </section>
          </div>
          <div class="flex min-w-0 flex-col gap-4 xl:col-span-2">
            <section class="app-card min-w-0 p-4" aria-labelledby="cc-sales">
              <h2 id="cc-sales" class="text-base font-semibold text-slate-900">{{ oneDay ? 'Net sales by hour' : 'Net sales by day' }}</h2>
              <p class="text-sm text-slate-500">{{ oneDay ? 'Each hour of the day, in Malaysia time.' : 'Each day, with the same days before it laid over them in grey.' }}</p>
              <DailyChart
                v-if="chart"
                type="area"
                :labels="chart.labels"
                :titles="chart.titles"
                :current="chart.revenue"
                :previous="chart.previousRevenue"
                :previous-titles="chart.previousTitles"
                name="These days"
                :format="money"
                :axis="moneyShort"
              />
            </section>
            <section class="app-card min-w-0 p-4" aria-labelledby="cc-orders">
              <h2 id="cc-orders" class="text-base font-semibold text-slate-900">{{ oneDay ? 'Orders by hour' : 'Orders by day' }}</h2>
              <p class="text-sm text-slate-500">Completed, paid orders.</p>
              <DailyChart v-if="chart" type="bar" :labels="chart.labels" :titles="chart.titles" :current="chart.orders" name="Orders" :format="count" :axis="axisCount" :height="220" />
              <details class="no-print mt-2 rounded-lg border border-slate-200">
                <summary class="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-slate-700">Show the figures as a table</summary>
                <div class="max-h-80 overflow-auto">
                  <table class="w-full text-sm">
                    <thead class="sticky top-0 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <th scope="col" class="px-3 py-2 font-medium">{{ oneDay ? 'Hour' : 'Day' }}</th>
                        <th scope="col" class="px-3 py-2 text-right font-medium">Net sales</th>
                        <th scope="col" class="px-3 py-2 text-right font-medium">Orders</th>
                        <template v-if="!oneDay">
                          <th scope="col" class="px-3 py-2 font-medium">Day before</th>
                          <th scope="col" class="px-3 py-2 text-right font-medium">Net sales then</th>
                        </template>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 tabular-nums">
                      <tr v-for="(label, i) in chart?.titles ?? []" :key="label">
                        <td class="px-3 py-1.5 text-slate-900">{{ label }}</td>
                        <td class="px-3 py-1.5 text-right text-slate-900">{{ money(chart!.revenue[i]) }}</td>
                        <td class="px-3 py-1.5 text-right text-slate-900">{{ count(chart!.orders[i]) }}</td>
                        <template v-if="!oneDay">
                          <td class="px-3 py-1.5 text-slate-600">{{ chart!.previousTitles?.[i] }}</td>
                          <td class="px-3 py-1.5 text-right text-slate-600">{{ money(chart!.previousRevenue?.[i] ?? 0) }}</td>
                        </template>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </details>
            </section>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section class="app-card min-w-0 p-4" :class="showOutlets ? '' : 'xl:col-span-2'" aria-labelledby="cc-channels">
            <h2 id="cc-channels" class="text-base font-semibold text-slate-900">Net sales by channel</h2>
            <p class="mb-3 text-sm text-slate-500">Where the orders came from.</p>
            <RankedBars v-if="channelRows.length" :rows="channelRows" label="Net sales by channel" />
            <p v-else class="text-sm text-slate-600">No sales in these days.</p>
          </section>
          <section v-if="showOutlets" class="app-card min-w-0 p-4" aria-labelledby="cc-outlets">
            <h2 id="cc-outlets" class="text-base font-semibold text-slate-900">Net sales by outlet</h2>
            <p class="mb-3 text-sm text-slate-500">Pick an outlet above to see only its figures.</p>
            <RankedBars :rows="outletRows" label="Net sales by outlet" />
          </section>
        </div>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section class="app-card min-w-0 p-4" aria-labelledby="cc-items">
            <h2 id="cc-items" class="text-base font-semibold text-slate-900">Best sellers</h2>
            <p class="mb-3 text-sm text-slate-500">By sales, with each one's share of item sales.</p>
            <ol v-if="data.top_items.length" class="flex flex-col divide-y divide-slate-100">
              <li v-for="(item, i) in data.top_items" :key="item.product_id" class="flex items-center gap-3 py-2">
                <span class="w-5 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-500">{{ i + 1 }}</span>
                <img v-if="item.image_url" :src="item.image_url" alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-lg bg-slate-100 object-cover" />
                <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800" aria-hidden="true">{{ item.name.slice(0, 1) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-900">{{ item.name }}</p>
                  <p class="text-xs text-slate-500">{{ count(item.quantity) }} sold · {{ Math.round(item.share * 100) }}% of item sales</p>
                </div>
                <p class="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{{ money(item.sales) }}</p>
              </li>
            </ol>
            <p v-else class="text-sm text-slate-600">Nothing was sold in these days.</p>
          </section>

          <section class="app-card min-w-0 p-4" aria-labelledby="cc-recent">
            <h2 id="cc-recent" class="text-base font-semibold text-slate-900">Latest orders</h2>
            <p class="mb-3 text-sm text-slate-500">The last orders of these days, whatever became of them.</p>
            <div v-if="data.recent.length" class="overflow-x-auto">
              <table class="w-full text-sm sm:min-w-[520px]">
                <thead class="text-left text-slate-600">
                  <tr class="border-b border-slate-200">
                    <th scope="col" class="py-2 pr-3 font-medium">Order</th>
                    <th scope="col" class="hidden py-2 pr-3 font-medium sm:table-cell">Outlet</th>
                    <th scope="col" class="py-2 pr-3 text-right font-medium">Total</th>
                    <th scope="col" class="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="o in data.recent" :key="o.id">
                    <td class="py-2 pr-3">
                      <NuxtLink v-if="orderLink(o.id)" :to="orderLink(o.id)" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                        {{ o.order_number || 'No number' }}
                      </NuxtLink>
                      <span v-else class="font-medium text-slate-900">{{ o.order_number || 'No number' }}</span>
                      <span class="block text-xs text-slate-500">{{ orderTime(o.order_date) }} · {{ CHANNEL[o.channel] ?? o.channel }}{{ ORDER_TYPE[o.order_type] ? ` · ${ORDER_TYPE[o.order_type]}` : '' }}<span v-if="o.outlet_name" class="sm:hidden"> · {{ o.outlet_name }}</span></span>
                    </td>
                    <td class="hidden py-2 pr-3 text-slate-700 sm:table-cell">{{ o.outlet_name || '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right font-medium tabular-nums text-slate-900">{{ money(o.total) }}</td>
                    <td class="py-2">
                      <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset" :class="ORDER_STATE[o.state].cls">{{ ORDER_STATE[o.state].label }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="text-sm text-slate-600">No orders in these days.</p>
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

    <section class="no-print app-card mt-2 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5" aria-labelledby="vip-title">
      <div class="flex items-center gap-4">
        <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
          <Ticket class="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h2 id="vip-title" class="text-base font-semibold text-slate-900">VIP code</h2>
          <p class="text-sm text-slate-600">Makes one code for one customer. It gives that customer 5% off every order, for good.</p>
        </div>
      </div>
      <div class="flex flex-col items-stretch gap-2 sm:items-end">
        <button type="button" class="btn-outline" :disabled="makingVip" @click="makeVipCode">
          <LoaderCircle v-if="makingVip" class="h-4 w-4 animate-spin" aria-hidden="true" />
          {{ makingVip ? 'Making the code...' : 'Make a VIP code' }}
        </button>
        <div v-if="vipCode" class="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 py-1 pl-3 pr-1" role="status">
          <span class="select-all font-mono text-lg font-bold tracking-wider text-slate-900">{{ vipCode }}</span>
          <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="copyVipCode">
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
}
</style>
