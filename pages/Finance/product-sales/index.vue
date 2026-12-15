<script setup lang="ts">
// Product Sales: what each product sold over some days, what the free items and the vouchers took off it, what was
// left, and what it earned after its ingredients. Then the same by promotion, and the add-ons chosen. Everything is
// measured from paid orders; nothing here is a forecast.
import {
  ArrowDownRight, ArrowUpDown, ArrowUpRight, ChevronDown, ChevronUp, FileSpreadsheet, Lightbulb, Printer, RefreshCw, Search, X,
} from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import StatTile from '@/components/custom/insights/StatTile.vue'
import PeriodFilters from '@/components/custom/insights/PeriodFilters.vue'
import { PROMOTION_KIND, changeOf, count, money, percent, periodLabel, productSalesSheets, slugOf, type Delta } from '~/utils/insights'
import type { ProductSale, ProductSales } from '@/types/insights'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Product Sales` })

// The layout has loaded who is signed in before any page is drawn.
const profileStore = useMyProfileStore()
const { getProductSales } = useInsights()

const can = (permission: string) => {
  try {
    return profileStore.checkPermission(permission)
  } catch {
    return false
  }
}
const seesSales = computed(() => can('read_finance_overview'))

// ------------------------------------------------------------------------------- days, outlet, category and tab

const TABS = [
  { key: 'products', label: 'By product' },
  { key: 'promotions', label: 'By promotion' },
  { key: 'add-ons', label: 'Add-ons' },
] as const
type TabKey = (typeof TABS)[number]['key']

const categoryId = ref('')
const tab = ref<TabKey>('products')
const { asked, today, range, customFrom, customTo, outletId, days, rangeProblem, pickCustom, remember } = useInsightPeriod(() => ({
  category: categoryId.value,
  tab: tab.value === 'products' ? '' : tab.value,
}))
categoryId.value = asked('category')
if (TABS.some((t) => t.key === asked('tab'))) tab.value = asked('tab') as TabKey
watch(tab, remember)

// ---------------------------------------------------------------------------------------------------------- loading

const data = ref<ProductSales | null>(null)
const loading = ref(false)
const error = ref('')

// Only the newest request may fill the page: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  if (!seesSales.value || rangeProblem.value) return
  const mine = ++request
  loading.value = true
  try {
    const res = await getProductSales({
      from: days.value.from,
      to: days.value.to,
      outlet_id: outletId.value || undefined,
      category_id: categoryId.value || undefined,
    })
    if (mine !== request) return
    data.value = res
    error.value = ''
  } catch (e: any) {
    if (mine !== request) return
    // An outlet or a category from an old link that is gone, or not this business's: show them all instead.
    if (e?.statusCode === 404 || e?.data?.code === 'not_found') {
      if (categoryId.value && (String(e?.data?.message ?? '').includes('Category') || !outletId.value)) {
        categoryId.value = ''
        return
      }
      if (outletId.value) {
        outletId.value = ''
        return
      }
    }
    error.value = crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}

watch([() => days.value.from, () => days.value.to, outletId, categoryId, rangeProblem], () => {
  if (rangeProblem.value) return
  remember()
  load()
})
onMounted(load)
onBeforeUnmount(() => {
  request++
})

// ------------------------------------------------------------------------------------------------------- the figures

const outletName = computed(() => data.value?.outlets.find((o) => o.id === data.value?.outlet_id)?.name ?? 'All outlets')
const categoryName = computed(() => data.value?.categories.find((c) => c.id === data.value?.category_id)?.name ?? 'All categories')
const checkedAt = computed(() =>
  data.value ? new Intl.DateTimeFormat('en-MY', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(data.value.checked_at)) : '',
)
const caption = computed(() => {
  const m = data.value
  if (!m) return ''
  const before = m.days === 1 ? 'the day before' : `the ${m.days} days before`
  return `${periodLabel(m.from, m.to)} · ${outletName.value} · ${categoryName.value} · compared with ${before}, ${periodLabel(m.previous_from, m.previous_to)}`
})

const shareOf = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%')
const promoShare = (t: { quantity: number; voucher_quantity: number; free_quantity: number }) =>
  t.quantity > 0 ? ((t.voucher_quantity + t.free_quantity) / t.quantity) * 100 : 0

const tiles = computed(() => {
  const m = data.value
  if (!m) return []
  const cur = m.current
  const prev = m.previous
  const off = cur.free_worth + cur.voucher_discount
  const onPromo = cur.voucher_quantity + cur.free_quantity
  const freeCost = m.promotions.filter((p) => p.kind === 'free_item' && p.cost !== null).reduce((sum, p) => sum + (p.cost ?? 0), 0)
  return [
    {
      key: 'net', label: 'Net sales', value: money(cur.net), delta: changeOf(cur.net, prev.net), before: `Was ${money(prev.net)}`,
      help: 'What the products brought in after free items and voucher discounts, before service charge, tax and rounding.',
    },
    {
      key: 'discounts', label: 'Promotion discounts', value: money(off),
      before: off > 0
        ? `${shareOf(off, cur.gross)} of gross · vouchers ${money(cur.voucher_discount)} · free items ${money(cur.free_worth)}`
        : `Was ${money(prev.free_worth + prev.voucher_discount)}`,
      help: 'What promotions took off: each order\'s voucher discount, and the free items at today\'s menu price.',
    },
    {
      key: 'promo', label: 'Sold on a promotion', value: cur.quantity ? percent(promoShare(cur)) : 'No sales',
      before: cur.quantity ? `${count(onPromo)} of ${count(cur.quantity)} items · was ${percent(promoShare(prev))}` : undefined,
      help: 'The share of items sold in an order that used a voucher, or given free.',
    },
    {
      key: 'free', label: 'Given free', value: count(cur.free_quantity),
      before: cur.free_quantity
        ? `Worth ${money(cur.free_worth)} at menu price${freeCost > 0 ? ` · ${money(freeCost)} in ingredients` : ''}`
        : `Was ${count(prev.free_quantity)}`,
      help: 'Items given free by a Free Item Promo. They are worth their menu price today; their ingredients are what they cost to make.',
    },
    {
      key: 'profit', label: 'Profit after discounts',
      value: cur.margin_percent !== null ? money(cur.profit) : cur.quantity ? 'Not known' : 'No sales',
      delta: cur.margin_percent !== null && prev.margin_percent !== null ? changeOf(cur.profit, prev.profit, true, true) : null,
      before: cur.margin_percent !== null ? `${percent(cur.margin_percent)} margin on ${money(cur.costed_net)} net` : undefined,
      note: cur.margin_percent !== null && cur.cost_known_share < 0.995 ? `Covers only the ${shareOf(cur.cost_known_share, 1)} of sales whose cost is known.` : undefined,
      help: 'Net sales less the ingredients of every item sold, the free ones too, for products whose recipe and ingredient prices are set. Ingredients are priced as they are today.',
    },
  ]
})

// ----------------------------------------------------------------------------------------------- the products table

type SortKey = 'name' | 'quantity' | 'gross' | 'free_worth' | 'voucher_discount' | 'net' | 'cost' | 'profit' | 'margin_percent'
const COLUMNS: { key: SortKey; label: string; title: string }[] = [
  { key: 'quantity', label: 'Items sold', title: 'How many sold, and the change from the days before' },
  { key: 'gross', label: 'Gross', title: 'At the price charged, and the free ones at today\'s menu price' },
  { key: 'free_worth', label: 'Free items', title: 'The ones given free, at today\'s menu price' },
  { key: 'voucher_discount', label: 'Voucher share', title: 'Its share of the voucher discounts of the orders it was in' },
  { key: 'net', label: 'Net', title: 'Gross less free items and voucher share' },
  { key: 'cost', label: 'Ingredients', title: 'Of every one sold, the free ones too, at today\'s prices' },
  { key: 'profit', label: 'Profit', title: 'Net less ingredients: what was left after discounts' },
  { key: 'margin_percent', label: 'Margin', title: 'Profit as a share of net' },
]
const PAGE = 20
const PROMO_FILTERS = [
  { key: '', label: 'Every product' },
  { key: 'promo', label: 'Sold on a promotion' },
  { key: 'voucher', label: 'Sold on a voucher' },
  { key: 'free', label: 'Given free' },
  { key: 'none', label: 'No promotion' },
] as const
const search = ref('')
const promo = ref<(typeof PROMO_FILTERS)[number]['key']>('')
const sortKey = ref<SortKey>('net')
const sortDown = ref(true)
const showAll = ref(false)

const TONE = { good: 'text-emerald-800', bad: 'text-red-700', neutral: 'text-slate-500' }

const products = computed(() => data.value?.products ?? [])
const rows = computed<(ProductSale & { change: Delta | null })[]>(() => {
  let list = products.value
  if (promo.value === 'promo') list = list.filter((p) => p.voucher_quantity + p.free_quantity > 0)
  if (promo.value === 'voucher') list = list.filter((p) => p.voucher_quantity > 0)
  if (promo.value === 'free') list = list.filter((p) => p.free_quantity > 0)
  if (promo.value === 'none') list = list.filter((p) => p.voucher_quantity + p.free_quantity === 0)
  const q = search.value.trim().toLocaleLowerCase()
  if (q) list = list.filter((p) => p.name.toLocaleLowerCase().includes(q) || p.categories.some((c) => c.toLocaleLowerCase().includes(q)))
  const key = sortKey.value
  const sign = sortDown.value ? -1 : 1
  return [...list].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name)
    const x = a[key]
    const y = b[key]
    // A figure that is not known goes last, whichever way the column is sorted.
    if (x === null || y === null) return x === y ? a.name.localeCompare(b.name) : x === null ? 1 : -1
    return sign * (x - y) || a.name.localeCompare(b.name)
  }).map((p) => ({ ...p, change: p.previous_quantity ? changeOf(p.quantity, p.previous_quantity) : null }))
})
// The Total row adds up the rows shown, so it always matches what is above it.
const total = computed(() => {
  const sum = (f: (p: ProductSale) => number | null) => Math.round(rows.value.reduce((n, p) => n + (f(p) ?? 0), 0) * 100) / 100
  const costed = rows.value.filter((p) => p.profit !== null)
  const costedNet = costed.reduce((n, p) => n + p.net, 0)
  const profit = sum((p) => p.profit)
  return {
    quantity: sum((p) => p.quantity), voucher_quantity: sum((p) => p.voucher_quantity), free_quantity: sum((p) => p.free_quantity),
    gross: sum((p) => p.gross), free_worth: sum((p) => p.free_worth), voucher_discount: sum((p) => p.voucher_discount), net: sum((p) => p.net),
    cost: sum((p) => p.cost), profit, costed: costed.length, margin: costedNet > 0 ? (profit / costedNet) * 100 : null,
  }
})
const sortBy = (key: SortKey) => {
  if (sortKey.value === key) sortDown.value = !sortDown.value
  else [sortKey.value, sortDown.value] = [key, key !== 'name']
}
const ariaSort = (key: SortKey) => (sortKey.value === key ? (sortDown.value ? 'descending' : 'ascending') : 'none')
const filtered = computed(() => !!(promo.value || search.value.trim()))
const clearFilters = () => {
  promo.value = ''
  search.value = ''
}
/** What part of its gross a product kept, as a whole percentage. */
const kept = (p: { net: number; gross: number }) => (p.gross > 0 ? Math.max(0, Math.min(100, Math.round((p.net / p.gross) * 100))) : 0)
const promoWords = (p: { voucher_quantity: number; free_quantity: number }) =>
  [p.voucher_quantity ? `${count(p.voucher_quantity)} on a voucher` : '', p.free_quantity ? `${count(p.free_quantity)} free` : ''].filter(Boolean).join(' · ')

const productLink = (p: ProductSale) => (can('read_product') ? { path: '/product/products/product-edit', query: { id: p.product_id } } : undefined)

const promotions = computed(() => data.value?.promotions ?? [])
const addOns = computed(() => data.value?.add_ons ?? [])
const KIND_BADGE = {
  voucher: 'bg-sky-50 text-sky-800 ring-sky-200',
  free_item: 'bg-amber-50 text-amber-900 ring-amber-200',
  none: 'bg-slate-100 text-slate-700 ring-slate-200',
}

// ----------------------------------------------------------------------------------------------- export and print

const exporting = ref(false)
const exportExcel = async () => {
  const m = data.value
  if (!m || exporting.value) return
  exporting.value = true
  try {
    const XLSX = await import('xlsx')
    const book = XLSX.utils.book_new()
    for (const sheet of productSalesSheets(m, outletName.value, categoryName.value)) {
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name)
    }
    const parts = [m.outlet_id ? slugOf(outletName.value) : '', m.category_id ? slugOf(categoryName.value) : ''].filter(Boolean)
    XLSX.writeFile(book, `sante-product-sales-${m.from}-to-${m.to}${parts.map((p) => `-${p}`).join('')}.xlsx`)
  } finally {
    exporting.value = false
  }
}
// Every row prints, however many show on the screen.
const print = () => window.print()

const th = 'py-2 pr-3 font-medium'
const sortButton = 'inline-flex items-center gap-1 rounded hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
const field = 'h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
</script>

<template>
  <div id="product-sales" class="app-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">Product Sales</h1>
        <p class="mt-1 text-base text-slate-600">What each product sold, what promotions took off it, and what was left.</p>
      </div>
      <div v-if="seesSales && data" class="no-print flex items-center gap-3">
        <span class="text-sm text-slate-500">Checked at {{ checkedAt }}</span>
        <button type="button" class="btn-outline" :disabled="loading" @click="load">
          <RefreshCw class="h-4 w-4" :class="loading ? 'animate-spin motion-reduce:animate-none' : ''" aria-hidden="true" />
          Refresh
        </button>
      </div>
    </div>

    <div v-if="!seesSales" class="app-card p-5" role="status">
      <p class="text-base font-semibold text-slate-900">This page shows sales</p>
      <p class="mt-1 text-sm text-slate-600">It needs the "Read finance overview" permission. Ask an admin to tick it for your role in Roles & Access.</p>
    </div>

    <template v-else>
      <PeriodFilters
        v-model:range="range"
        v-model:from="customFrom"
        v-model:to="customTo"
        v-model:outlet="outletId"
        :today="today"
        :outlets="data?.outlets ?? []"
        id-prefix="ps"
        @custom="pickCustom"
      >
        <label for="ps-category" class="sr-only">Category</label>
        <select id="ps-category" v-model="categoryId" :class="[field, 'max-w-full shadow-sm']">
          <option value="">All categories</option>
          <option v-for="c in data?.categories ?? []" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <template #actions>
          <button type="button" class="btn-outline" :disabled="!data || exporting" @click="exportExcel">
            <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
            Export to Excel
          </button>
          <button type="button" class="btn-outline" :disabled="!data" @click="print">
            <Printer class="h-4 w-4" aria-hidden="true" />
            Print
          </button>
        </template>
      </PeriodFilters>
      <p v-if="rangeProblem" role="alert" class="text-sm font-medium text-red-700">{{ rangeProblem }}</p>
      <p v-else-if="caption" class="-mt-1 text-sm text-slate-600">{{ caption }}</p>

      <div v-if="error && !data" class="app-card flex flex-col items-start gap-3 p-5" role="alert">
        <p class="text-base font-semibold text-slate-900">The figures did not load</p>
        <p class="text-sm text-slate-600">{{ error }}</p>
        <button type="button" class="btn-outline" @click="load">Try again</button>
      </div>

      <div v-else-if="!data" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-busy="true" aria-label="Loading the figures">
        <Skeleton v-for="i in 5" :key="i" class="h-32 rounded-xl" />
        <Skeleton class="h-96 rounded-xl sm:col-span-2 xl:col-span-5" />
      </div>

      <div v-else class="flex flex-col gap-4 transition-opacity duration-200 motion-reduce:transition-none" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <p v-if="error" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          These figures could not be refreshed ({{ error }}). They are from {{ checkedAt }}.
        </p>

        <section aria-labelledby="ps-figures">
          <h2 id="ps-figures" class="sr-only">Key figures</h2>
          <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <li v-for="t in tiles" :key="t.key">
              <StatTile :label="t.label" :value="t.value" :delta="t.delta" :before="t.before" :note="t.note" :help="t.help" />
            </li>
          </ul>
        </section>

        <section class="app-card p-4" aria-labelledby="ps-notes">
          <h2 id="ps-notes" class="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Lightbulb class="h-5 w-5 text-emerald-700" aria-hidden="true" />
            What stands out
          </h2>
          <ul class="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-slate-700">
            <li v-for="n in data.notes" :key="n">{{ n }}</li>
          </ul>
        </section>

        <section class="app-card min-w-0 p-4" aria-labelledby="ps-tables">
          <h2 id="ps-tables" class="sr-only">The figures in detail</h2>
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="no-print inline-flex flex-wrap gap-1 rounded-lg border border-slate-300 bg-white p-1" role="tablist" aria-label="How to split the sales">
              <button
                v-for="t in TABS"
                :id="`ps-tab-${t.key}`"
                :key="t.key"
                type="button"
                role="tab"
                :aria-selected="tab === t.key"
                :aria-controls="`ps-panel-${t.key}`"
                class="min-h-[36px] rounded-md px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
                :class="tab === t.key ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'"
                @click="tab = t.key"
              >
                {{ t.label }}
                <span class="ml-1 font-normal opacity-80">{{ count(t.key === 'products' ? products.length : t.key === 'promotions' ? promotions.length : addOns.length) }}</span>
              </button>
            </div>
            <div v-if="tab === 'products'" class="no-print flex flex-wrap items-center gap-2">
              <div class="relative">
                <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <label for="ps-search" class="sr-only">Find a product</label>
                <input
                  id="ps-search"
                  v-model="search"
                  type="search"
                  placeholder="Find a product or category"
                  class="h-11 w-64 max-w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </div>
              <label for="ps-promo" class="sr-only">Promotion</label>
              <select id="ps-promo" v-model="promo" :class="field">
                <option v-for="f in PROMO_FILTERS" :key="f.key" :value="f.key">{{ f.label }}</option>
              </select>
            </div>
          </div>

          <!-- By product -->
          <div v-show="tab === 'products'" id="ps-panel-products" role="tabpanel" aria-labelledby="ps-tab-products" class="ps-panel">
            <h3 class="print-only mt-2 text-base font-semibold text-slate-900">By product</h3>
            <p v-if="filtered" class="no-print mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700" role="status">
              Showing {{ count(rows.length) }} of {{ count(products.length) }} products.
              <button type="button" class="inline-flex min-h-[32px] items-center gap-1 font-semibold text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="clearFilters">
                <X class="h-4 w-4" aria-hidden="true" />
                Show every product
              </button>
            </p>
            <div v-if="rows.length" class="mt-3 overflow-x-auto">
              <table class="w-full min-w-[1040px] text-sm">
                <thead class="text-left text-slate-600">
                  <tr class="border-b border-slate-200">
                    <th scope="col" :class="th" :aria-sort="ariaSort('name')">
                      <button type="button" :class="sortButton" @click="sortBy('name')">
                        Product
                        <ChevronUp v-if="sortKey === 'name' && !sortDown" class="h-4 w-4" aria-hidden="true" />
                        <ChevronDown v-else-if="sortKey === 'name'" class="h-4 w-4" aria-hidden="true" />
                        <ArrowUpDown v-else class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                    <th v-for="col in COLUMNS" :key="col.key" scope="col" :class="[th, 'text-right']" :aria-sort="ariaSort(col.key)">
                      <button type="button" :title="col.title" :class="sortButton" @click="sortBy(col.key)">
                        {{ col.label }}
                        <ChevronDown v-if="sortKey === col.key && sortDown" class="h-4 w-4" aria-hidden="true" />
                        <ChevronUp v-else-if="sortKey === col.key" class="h-4 w-4" aria-hidden="true" />
                        <ArrowUpDown v-else class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  <tr v-for="(p, i) in rows" :key="p.product_id" :class="!showAll && i >= PAGE ? 'hidden print:table-row' : ''">
                    <td class="py-2 pr-3">
                      <div class="flex items-center gap-3">
                        <img v-if="p.image_url" :src="p.image_url" alt="" loading="lazy" class="h-9 w-9 shrink-0 rounded-lg bg-slate-100 object-cover" />
                        <span v-else class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800" aria-hidden="true">{{ p.name.slice(0, 1) }}</span>
                        <div class="min-w-0">
                          <NuxtLink v-if="productLink(p)" :to="productLink(p)!" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{{ p.name }}</NuxtLink>
                          <span v-else class="font-medium text-slate-900">{{ p.name }}</span>
                          <span class="block text-xs text-slate-500">{{ p.categories.join(', ') || 'No category' }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      <span class="font-medium text-slate-900">{{ count(p.quantity) }}</span>
                      <span v-if="p.change" class="ml-1 inline-flex items-center text-xs" :class="TONE[p.change.tone]">
                        <ArrowUpRight v-if="p.change.direction === 'up'" class="h-3.5 w-3.5" aria-hidden="true" />
                        <ArrowDownRight v-else-if="p.change.direction === 'down'" class="h-3.5 w-3.5" aria-hidden="true" />
                        <span class="sr-only">{{ p.change.direction === 'flat' ? '' : p.change.direction }}</span>
                        {{ p.change.text }}
                      </span>
                      <span v-else class="ml-1 text-xs text-slate-500">new</span>
                      <span v-if="promoWords(p)" class="block text-xs text-slate-500">{{ promoWords(p) }}</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ money(p.gross) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ p.free_worth ? money(p.free_worth) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ p.voucher_discount ? money(p.voucher_discount) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      <span class="font-semibold text-slate-900">{{ money(p.net) }}</span>
                      <span class="mt-1 flex items-center justify-end gap-1.5 text-xs text-slate-500">
                        <span class="block h-1.5 w-14 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                          <span class="block h-full rounded-full bg-[#00A859]" :style="{ width: `${kept(p)}%` }" />
                        </span>
                        kept {{ kept(p) }}%
                      </span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right" :class="p.cost === null ? 'text-amber-800' : 'text-slate-700'">
                      {{ p.cost !== null ? money(p.cost) : 'Not set' }}
                      <span v-if="p.unit_cost !== null" class="block text-xs text-slate-500">{{ money(p.unit_cost) }} each</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right font-medium" :class="(p.profit ?? 0) < 0 ? 'text-red-700' : 'text-slate-900'">{{ p.profit !== null ? money(p.profit) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ p.margin_percent !== null ? `${Math.round(p.margin_percent)}%` : '—' }}</td>
                  </tr>
                </tbody>
                <tfoot class="tabular-nums">
                  <tr class="border-t-2 border-slate-300 font-semibold text-slate-900">
                    <th scope="row" class="py-2 pr-3 text-left">Total{{ filtered ? ` of the ${count(rows.length)} shown` : '' }}</th>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      {{ count(total.quantity) }}
                      <span v-if="promoWords(total)" class="block text-xs font-normal text-slate-500">{{ promoWords(total) }}</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">{{ money(total.gross) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">{{ total.free_worth ? money(total.free_worth) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">{{ total.voucher_discount ? money(total.voucher_discount) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">{{ money(total.net) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      {{ total.costed ? money(total.cost) : '—' }}
                      <span v-if="total.costed && total.costed < rows.length" class="block text-xs font-normal text-slate-500">{{ count(total.costed) }} of {{ count(rows.length) }} products</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right" :class="total.profit < 0 ? 'text-red-700' : ''">{{ total.costed ? money(total.profit) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">{{ total.margin !== null ? `${Math.round(total.margin)}%` : '—' }}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p v-else class="mt-3 text-sm text-slate-600">{{ products.length ? 'No product fits what you picked.' : 'Nothing was sold in these days.' }}</p>
            <button v-if="!showAll && rows.length > PAGE" type="button" class="btn-outline no-print mt-3" @click="showAll = true">
              Show all {{ count(rows.length) }} products
            </button>
          </div>

          <!-- By promotion -->
          <div v-show="tab === 'promotions'" id="ps-panel-promotions" role="tabpanel" aria-labelledby="ps-tab-promotions" class="ps-panel">
            <h3 class="print-only mt-4 text-base font-semibold text-slate-900">By promotion</h3>
            <div v-if="promotions.length" class="mt-3 overflow-x-auto">
              <table class="w-full min-w-[980px] text-sm">
                <thead class="text-left text-slate-600">
                  <tr class="border-b border-slate-200">
                    <th scope="col" :class="th">Promotion</th>
                    <th scope="col" :class="[th, 'text-right']">Orders</th>
                    <th scope="col" :class="[th, 'text-right']" title="The items it applied to: a voucher's order's items, or the free ones">Items</th>
                    <th scope="col" :class="[th, 'text-right']" title="Those items at the price charged, and the free ones at today's menu price">Gross</th>
                    <th scope="col" :class="[th, 'text-right']" title="The voucher's discount, or the free ones at menu price">Took off</th>
                    <th scope="col" :class="[th, 'text-right']">Net</th>
                    <th scope="col" :class="[th, 'text-right']" title="What one of its orders brought in after it">Per order</th>
                    <th scope="col" :class="[th, 'text-right']" title="A free item: what was paid for in the same orders">Bought alongside</th>
                    <th scope="col" :class="[th, 'text-right']" title="A free item: what the free ones cost to make, at today's prices">Ingredients</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  <tr v-for="p in promotions" :key="`${p.kind}-${p.id}`">
                    <td class="py-2 pr-3">
                      <span class="font-medium text-slate-900">{{ p.name }}</span>
                      <span class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span v-if="p.kind !== 'none'" class="inline-flex rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset" :class="KIND_BADGE[p.kind]">{{ PROMOTION_KIND[p.kind] }}</span>
                        <span v-if="p.code">Code {{ p.code }}</span>
                        <span v-if="p.kind === 'none'">Items sold at their price</span>
                      </span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      <span class="font-medium text-slate-900">{{ count(p.orders) }}</span>
                      <span class="block text-xs text-slate-500">{{ count(p.customers) }} {{ p.customers === 1 ? 'customer' : 'customers' }}</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ count(p.quantity) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ money(p.gross) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      <span class="font-medium text-slate-900">{{ p.discount ? money(p.discount) : '—' }}</span>
                      <span v-if="p.discount" class="block text-xs text-slate-500">{{ shareOf(p.discount, p.gross) }} of gross</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right font-semibold text-slate-900">{{ money(p.net) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ p.average_order !== null ? money(p.average_order) : '—' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">
                      <template v-if="p.kind === 'free_item'">
                        {{ money(p.alongside) }}
                        <span class="block text-xs text-slate-500">in {{ count(p.alongside_orders) }} of {{ count(p.orders) }} orders</span>
                      </template>
                      <template v-else>—</template>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right" :class="p.kind === 'free_item' && p.cost === null ? 'text-amber-800' : 'text-slate-700'">
                      {{ p.kind !== 'free_item' ? '—' : p.cost !== null ? money(p.cost) : 'Not set' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="mt-3 text-sm text-slate-600">Nothing was sold in these days.</p>
          </div>

          <!-- Add-ons -->
          <div v-show="tab === 'add-ons'" id="ps-panel-add-ons" role="tabpanel" aria-labelledby="ps-tab-add-ons" class="ps-panel">
            <h3 class="print-only mt-4 text-base font-semibold text-slate-900">Add-ons</h3>
            <div v-if="addOns.length" class="mt-3 overflow-x-auto">
              <table class="w-full min-w-[640px] text-sm">
                <thead class="text-left text-slate-600">
                  <tr class="border-b border-slate-200">
                    <th scope="col" :class="th">Add-on</th>
                    <th scope="col" :class="[th, 'text-right']">Sold</th>
                    <th scope="col" :class="[th, 'text-right']">Orders</th>
                    <th scope="col" :class="[th, 'text-right']" title="What was sold, at the add-on's price today">Value</th>
                    <th scope="col" :class="[th, 'text-right']" title="Of the items sold that offer it, how many took it">Taken</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  <tr v-for="a in addOns" :key="a.option_id">
                    <td class="py-2 pr-3">
                      <span class="font-medium text-slate-900">{{ a.name }}</span>
                      <span v-if="a.group" class="block text-xs text-slate-500">{{ a.group }}</span>
                    </td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right font-medium text-slate-900">{{ count(a.quantity) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ count(a.orders) }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ a.value ? money(a.value) : 'Free' }}</td>
                    <td class="whitespace-nowrap py-2 pr-3 text-right">
                      <template v-if="a.take_rate !== null">
                        <span class="font-medium text-slate-900">{{ Math.round(a.take_rate * 100) }}%</span>
                        <span class="mt-1 flex items-center justify-end gap-1.5 text-xs text-slate-500">
                          <span class="block h-1.5 w-14 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                            <span class="block h-full rounded-full bg-[#00A859]" :style="{ width: `${Math.round(a.take_rate * 100)}%` }" />
                          </span>
                          {{ count(a.taken) }} of {{ count(a.offered) }} items
                        </span>
                      </template>
                      <template v-else>—</template>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="mt-3 text-sm text-slate-600">No add-on was chosen in these days.</p>
          </div>

          <details class="mt-4 rounded-lg border border-slate-200">
            <summary class="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-slate-700">How this is worked out</summary>
            <ul class="flex list-disc flex-col gap-1 px-3 pb-3 pl-7 text-sm text-slate-700">
              <li>An order counts once it is paid, unless it was cancelled. Products sold on lines of their own are counted; add-ons the POS sends as lines of their own are left out, as on the Sales pages.</li>
              <li>Gross is each product at the price charged, with the add-ons chosen with it. A free item counts at its menu price today.</li>
              <li>A voucher's discount is on the whole order. It is spread over the order's items by what each brought in, so a RM 10 voucher on a RM 30 burger and a RM 10 drink takes RM 7.50 off the burger and RM 2.50 off the drink.</li>
              <li>Net is gross less free items and voucher share, before service charge, tax and rounding. It is not the net total of the Full Report, which has those in.</li>
              <li>Ingredients are a product's recipe in Products, at each ingredient's price today, for every one sold, the free ones too. The add-ons' ingredients are not counted.</li>
              <li>An add-on's value is how many sold at its price today. Taken is how many of the items that offer it, now or in these days, were sold with it.</li>
            </ul>
          </details>
        </section>
      </div>
    </template>
  </div>
</template>

<style>
.print-only {
  display: none;
}
/* Print the page alone: no menu, no buttons, every table, each row kept whole. */
@media print {
  body * {
    visibility: hidden !important;
  }
  #product-sales,
  #product-sales * {
    visibility: visible !important;
  }
  #product-sales {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    padding: 0;
  }
  #product-sales .no-print {
    display: none !important;
  }
  #product-sales .print-only,
  #product-sales .ps-panel {
    display: block !important;
  }
  #product-sales tr {
    break-inside: avoid;
  }
}
</style>
