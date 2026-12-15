<script setup lang="ts">
// Menu Intelligence: which dishes sell, which earn, and what to do about the rest, over some days against the days
// before, for every outlet or one, every category or one. Sales are measured. What a dish earns comes from its recipe
// at today's ingredient prices. The suggestions are menu engineering's usual advice, kept apart from the figures they
// answer. Nothing here is a forecast.
import {
  ArrowDownRight, ArrowUpDown, ArrowUpRight, ChevronDown, ChevronUp, Download, Info, OctagonAlert, Printer, RefreshCw, Search, ThumbsUp,
  TriangleAlert, X,
} from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import StatTile from '@/components/custom/insights/StatTile.vue'
import RankedBars from '@/components/custom/insights/RankedBars.vue'
import MenuMatrix from '@/components/custom/insights/MenuMatrix.vue'
import PeriodFilters from '@/components/custom/insights/PeriodFilters.vue'
import { DISH_CLASS, changeOf, count, downloadText, menuCsv, money, percent, periodLabel, pointsOf, slugOf, type Delta } from '~/utils/insights'
import type { Dish, DishClass, MenuIntelligence, MenuSuggestion, RankedRow } from '@/types/insights'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Menu Intelligence` })

// The layout has loaded who is signed in before any page is drawn.
const profileStore = useMyProfileStore()
const { getMenuIntelligence } = useInsights()
const route = useRoute()

const can = (permission: string) => {
  try {
    return profileStore.checkPermission(permission)
  } catch {
    return false
  }
}
const seesSales = computed(() => can('read_finance_overview'))

// ------------------------------------------------------------------------------------- days, outlet and category

const categoryId = ref('')
const { asked, today, range, customFrom, customTo, outletId, days, rangeProblem, pickCustom, remember } = useInsightPeriod(() => ({
  category: categoryId.value,
}))
categoryId.value = asked('category')

// ---------------------------------------------------------------------------------------------------------- loading

const data = ref<MenuIntelligence | null>(null)
const loading = ref(false)
const error = ref('')

// Only the newest request may fill the page: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  if (!seesSales.value || rangeProblem.value) return
  const mine = ++request
  loading.value = true
  try {
    const res = await getMenuIntelligence({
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

const dishes = computed(() => data.value?.dishes ?? [])
const sold = computed(() => dishes.value.filter((d) => d.quantity > 0))
const costed = computed(() => sold.value.filter((d) => d.unit_cost !== null))
const shareOf = (part: number) => `${Math.round(part * 100)}%`
// A part of this page, with the days and outlet kept in the address.
const here = (hash: string) => `${route.fullPath.split('#')[0]}${hash}`

const tiles = computed(() => {
  const m = data.value
  if (!m) return []
  const cur = m.current
  const prev = m.previous
  const anySold = sold.value.length > 0
  const known = shareOf(cur.cost_known_share)
  return [
    {
      key: 'sales', label: 'Dish sales', value: money(cur.sales), delta: changeOf(cur.sales, prev.sales), before: `Was ${money(prev.sales)}`, to: here('#mi-dishes'),
      help: 'What the dishes brought in: each dish\'s lines, with the add-ons chosen with it, before order discounts. Add-ons sold on lines of their own are left out, as on the Sales pages.',
    },
    {
      key: 'sold', label: 'Dishes sold', value: count(cur.quantity), delta: changeOf(cur.quantity, prev.quantity),
      before: `${count(cur.dishes)} different · was ${count(prev.quantity)}`, to: here('#mi-dishes'), help: 'How many dishes were sold, each one counted.',
    },
    {
      key: 'margin', label: 'Gross margin', value: cur.margin_percent !== null ? percent(cur.margin_percent) : anySold ? 'Not known' : 'No sales',
      delta: cur.margin_percent !== null && prev.margin_percent !== null ? pointsOf(cur.margin_percent, prev.margin_percent, true) : null,
      before: cur.margin_percent !== null ? `${money(cur.gross_profit)} earned after ingredients` : undefined,
      note: cur.margin_percent !== null && cur.cost_known_share < 0.995 ? `Covers only the ${known} of sales whose cost is known.` : undefined,
      to: here('#mi-matrix'),
      help: 'What the dishes whose cost is known earned after their ingredients, as a share of their sales. Ingredients are priced as they are today.',
    },
    {
      key: 'known', label: 'Cost known', value: anySold ? known : 'No sales',
      before: anySold ? `${costed.value.length} of ${sold.value.length} dishes sold have a recipe with prices` : undefined,
      note: anySold && cur.cost_known_share < 0.995 ? 'Set the missing recipes in Products to see what those dishes earn.' : undefined,
      to: can('read_product') ? '/product/products' : undefined,
      help: 'The share of dish sales made by dishes whose ingredients, and those ingredients\' prices, are set.',
    },
  ]
})

const CLASSES = Object.keys(DISH_CLASS) as DishClass[]
const PLACES: DishClass[] = ['star', 'plowhorse', 'puzzle', 'dog']
const classCount = computed(() => {
  const counts = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<DishClass, number>
  for (const d of dishes.value) counts[d.class]++
  return counts
})
const placed = computed(() => PLACES.reduce((n, c) => n + classCount.value[c], 0))

const bestSellers = computed<RankedRow[]>(() =>
  [...sold.value]
    .sort((a, b) => b.quantity - a.quantity || b.sales - a.sales)
    .slice(0, 5)
    .map((d) => ({ key: d.product_id, name: d.name, value: d.quantity, valueText: `${count(d.quantity)} sold`, detail: `${money(d.sales)} · ${shareOf(d.share)} of dish sales` })))
const mostProfitable = computed<RankedRow[]>(() =>
  costed.value
    .filter((d) => (d.gross_profit ?? 0) > 0)
    .sort((a, b) => (b.gross_profit ?? 0) - (a.gross_profit ?? 0))
    .slice(0, 5)
    .map((d) => ({
      key: d.product_id, name: d.name, value: d.gross_profit ?? 0, valueText: money(d.gross_profit ?? 0),
      detail: `${money(d.unit_margin ?? 0)} on each${d.margin_percent !== null ? ` · ${Math.round(d.margin_percent)}% margin` : ''}`,
    })))
const lowestSellers = computed(() => [...sold.value].sort((a, b) => a.quantity - b.quantity || a.sales - b.sales).slice(0, 5))
const unsold = computed(() => dishes.value.filter((d) => d.class === 'not_sold' && d.on_menu))
const categoryRows = computed<RankedRow[]>(() =>
  (data.value?.category_sales ?? [])
    .filter((c) => c.sales > 0)
    .map((c) => ({
      key: c.id || 'none',
      name: c.name,
      value: c.sales,
      valueText: money(c.sales),
      detail: [
        `${shareOf(c.share)} of dish sales`,
        c.margin_percent !== null ? `${Math.round(c.margin_percent)}% margin${c.cost_known_share < 0.995 ? ` on ${shareOf(c.cost_known_share)} of sales` : ''}` : 'cost not known',
        c.previous_sales > 0 ? `was ${money(c.previous_sales)}` : '',
      ].filter(Boolean).join(' · '),
    })))
const pickCategory = (key: string) => {
  if (key !== 'none') categoryId.value = key
}

// ------------------------------------------------------------------------------------------------------ suggestions

const LEVEL = {
  critical: { label: 'Urgent', icon: OctagonAlert, box: 'border-red-200 bg-red-50', tint: 'text-red-700' },
  warning: { label: 'Check', icon: TriangleAlert, box: 'border-amber-200 bg-amber-50', tint: 'text-amber-800' },
  info: { label: 'Note', icon: Info, box: 'border-slate-200 bg-slate-50', tint: 'text-slate-700' },
  good: { label: 'Going well', icon: ThumbsUp, box: 'border-emerald-200 bg-emerald-50', tint: 'text-emerald-800' },
}

// ------------------------------------------------------------------------------------------------- the dishes table

type SortKey = 'name' | 'quantity' | 'sales' | 'average_price' | 'unit_cost' | 'unit_margin' | 'margin_percent' | 'gross_profit'
const COLUMNS: { key: SortKey; label: string; title: string }[] = [
  { key: 'quantity', label: 'Sold', title: 'How many sold, and the change from the days before' },
  { key: 'sales', label: 'Sales', title: 'What it brought in, and its share of dish sales' },
  { key: 'average_price', label: 'Price', title: 'What one brought in, on average' },
  { key: 'unit_cost', label: 'Ingredients', title: 'For one, by its recipe at today\'s prices' },
  { key: 'unit_margin', label: 'Earns', title: 'On each, after ingredients' },
  { key: 'margin_percent', label: 'Margin', title: 'What it earned as a share of its sales' },
  { key: 'gross_profit', label: 'Gross profit', title: 'Its sales less the ingredients of all it sold' },
]
const PAGE = 20

const search = ref('')
const place = ref<DishClass | ''>('')
// The dishes a suggestion is about, when someone asked to see them.
const only = ref<{ ids: string[]; title: string } | null>(null)
const sortKey = ref<SortKey>('sales')
const sortDown = ref(true)
const showAll = ref(false)

const TONE = { good: 'text-emerald-800', bad: 'text-red-700', neutral: 'text-slate-500' }

const rows = computed<(Dish & { change: Delta | null })[]>(() => {
  let list = dishes.value
  if (only.value) {
    const ids = new Set(only.value.ids)
    list = list.filter((d) => ids.has(d.product_id))
  }
  if (place.value) list = list.filter((d) => d.class === place.value)
  const q = search.value.trim().toLocaleLowerCase()
  if (q) list = list.filter((d) => d.name.toLocaleLowerCase().includes(q) || d.categories.some((c) => c.toLocaleLowerCase().includes(q)))
  const key = sortKey.value
  const sign = sortDown.value ? -1 : 1
  return [...list].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name)
    const x = a[key]
    const y = b[key]
    // A figure that is not known goes last, whichever way the column is sorted.
    if (x === null || y === null) return x === y ? a.name.localeCompare(b.name) : x === null ? 1 : -1
    return sign * (x - y) || a.name.localeCompare(b.name)
  }).map((d) => ({ ...d, change: d.quantity || d.previous_quantity ? changeOf(d.quantity, d.previous_quantity) : null }))
})
const sortBy = (key: SortKey) => {
  if (sortKey.value === key) sortDown.value = !sortDown.value
  else [sortKey.value, sortDown.value] = [key, key !== 'name']
}
const ariaSort = (key: SortKey) => (sortKey.value === key ? (sortDown.value ? 'descending' : 'ascending') : 'none')
const filtered = computed(() => !!(only.value || place.value || search.value.trim()))
const clearFilters = () => {
  only.value = null
  place.value = ''
  search.value = ''
}

const toTable = () =>
  nextTick(() =>
    document.getElementById('mi-dishes')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))
const showSuggestion = (s: MenuSuggestion) => {
  clearFilters()
  only.value = { ids: s.product_ids, title: s.title }
  toTable()
}
const showPlace = (c: DishClass) => {
  clearFilters()
  place.value = c
  toTable()
}
const showDish = (d: Dish) => {
  clearFilters()
  search.value = d.name
  toTable()
}

const productLink = (d: Dish) => (can('read_product') ? { path: '/product/products/product-edit', query: { id: d.product_id } } : undefined)

// ----------------------------------------------------------------------------------------------- export and print

const exportCsv = () => {
  const m = data.value
  if (!m) return
  const parts = [m.outlet_id ? slugOf(outletName.value) : '', m.category_id ? slugOf(categoryName.value) : ''].filter(Boolean)
  downloadText(`sante-menu-intelligence-${m.from}-to-${m.to}${parts.map((p) => `-${p}`).join('')}.csv`, menuCsv(m, outletName.value, categoryName.value))
}
// Every row prints, however many show on the screen.
const print = () => window.print()
</script>

<template>
  <div id="menu-intelligence" class="app-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">Menu Intelligence</h1>
        <p class="mt-1 text-base text-slate-600">Which dishes sell, which earn, and what to do about the rest.</p>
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
        id-prefix="mi"
        @custom="pickCustom"
      >
        <label for="mi-category" class="sr-only">Category</label>
        <select
          id="mi-category"
          v-model="categoryId"
          class="h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <option value="">All categories</option>
          <option v-for="c in data?.categories ?? []" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <template #actions>
          <button type="button" class="btn-outline" :disabled="!data" @click="exportCsv">
            <Download class="h-4 w-4" aria-hidden="true" />
            Download CSV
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

      <div v-else-if="!data" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading the figures">
        <Skeleton v-for="i in 4" :key="i" class="h-36 rounded-xl" />
        <Skeleton class="h-96 rounded-xl sm:col-span-2 xl:col-span-4" />
      </div>

      <div v-else class="flex flex-col gap-4 transition-opacity duration-200 motion-reduce:transition-none" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <p v-if="error" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          These figures could not be refreshed ({{ error }}). They are from {{ checkedAt }}.
        </p>

        <section aria-labelledby="mi-figures">
          <h2 id="mi-figures" class="sr-only">Key figures</h2>
          <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <li v-for="t in tiles" :key="t.key">
              <StatTile :label="t.label" :value="t.value" :delta="t.delta" :before="t.before" :note="t.note" :help="t.help" :to="t.to" />
            </li>
          </ul>
        </section>

        <div class="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <!-- What to do: first on a phone and to a screen reader, on the right on a computer. -->
          <section class="app-card min-w-0 p-4 xl:order-last xl:self-start" aria-labelledby="mi-suggestions">
            <h2 id="mi-suggestions" class="text-base font-semibold text-slate-900">What the figures suggest</h2>
            <p class="text-sm text-slate-500">
              Each says what was measured, then what menu engineering would usually do about it. The suggestions are advice, not measurements or forecasts.
            </p>
            <ul v-if="data.suggestions.length" class="mt-3 flex flex-col gap-2">
              <li v-for="s in data.suggestions" :key="s.kind" class="flex gap-3 rounded-lg border p-3" :class="LEVEL[s.level].box">
                <component :is="LEVEL[s.level].icon" class="mt-0.5 h-5 w-5 shrink-0" :class="LEVEL[s.level].tint" aria-hidden="true" />
                <div class="min-w-0">
                  <p class="text-xs font-semibold uppercase tracking-wide" :class="LEVEL[s.level].tint">{{ LEVEL[s.level].label }}</p>
                  <p class="text-sm font-semibold text-slate-900">{{ s.title }}</p>
                  <p class="text-sm text-slate-700">{{ s.fact }}</p>
                  <p v-if="s.advice" class="mt-1 text-sm text-slate-700"><span class="font-semibold text-slate-900">Suggestion:</span> {{ s.advice }}</p>
                  <button
                    type="button"
                    class="no-print mt-1 inline-flex min-h-[32px] items-center text-sm font-semibold text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    @click="showSuggestion(s)"
                  >
                    Show {{ s.product_ids.length === 1 ? 'this dish' : `these ${s.product_ids.length} dishes` }}
                  </button>
                </div>
              </li>
            </ul>
            <p v-else class="mt-3 text-sm text-slate-600">{{ sold.length ? 'Nothing stands out in these days.' : 'No dishes were sold in these days.' }}</p>
          </section>

          <div class="flex min-w-0 flex-col gap-4 xl:col-span-2">
            <section id="mi-matrix" class="app-card min-w-0 scroll-mt-4 p-4" aria-labelledby="mi-matrix-title">
              <h2 id="mi-matrix-title" class="text-base font-semibold text-slate-900">Menu engineering matrix</h2>
              <p class="text-sm text-slate-500">
                Each dish sold whose cost is known: how many sold, against what one earned after its ingredients.
                <template v-if="data.matrix.profitable_at !== null">
                  The dashed lines are where popular starts ({{ count(Math.ceil(data.matrix.popular_at)) }} sold) and the average a dish earned ({{ money(data.matrix.profitable_at) }}).
                </template>
                Pick a dot to find its dish in the table.
              </p>
              <MenuMatrix
                v-if="placed && data.matrix.profitable_at !== null"
                class="mt-2"
                :dishes="dishes"
                :popular-at="data.matrix.popular_at"
                :profitable-at="data.matrix.profitable_at"
                @pick="showDish"
              />
              <p v-else class="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                {{ sold.length ? 'None of the dishes sold has its ingredients and their prices set, so none can be placed. Set their recipes in Products.' : 'No dishes were sold in these days.' }}
              </p>
              <ul class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="The places in the matrix">
                <li v-for="c in CLASSES" :key="c">
                  <button
                    type="button"
                    class="flex w-full items-start gap-2 rounded-lg border border-slate-200 p-2 text-left transition-colors duration-200 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-default disabled:opacity-60 disabled:hover:border-slate-200 motion-reduce:transition-none"
                    :disabled="!classCount[c]"
                    @click="showPlace(c)"
                  >
                    <span class="mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-white" :style="{ background: DISH_CLASS[c].color }" aria-hidden="true" />
                    <span class="min-w-0">
                      <span class="block text-sm font-semibold text-slate-900">{{ DISH_CLASS[c].plural }} · {{ count(classCount[c]) }}</span>
                      <span class="block text-xs text-slate-600">{{ DISH_CLASS[c].hint }}</span>
                    </span>
                  </button>
                </li>
              </ul>
              <details class="mt-3 rounded-lg border border-slate-200">
                <summary class="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-slate-700">How this is worked out</summary>
                <ul class="flex list-disc flex-col gap-1 px-3 pb-3 pl-7 text-sm text-slate-700">
                  <li>Sales are each dish's lines in paid orders that were not cancelled: the add-ons chosen with it are in, order discounts are not taken off. Add-ons sold on lines of their own are left out, as on the Sales pages.</li>
                  <li>A dish's cost is its recipe in Products, at each ingredient's price today. The add-ons' ingredients are not counted, so a dish sold with paid add-ons earns a little less than it shows.</li>
                  <li>Popular: a dish sold at least 70% of an equal share of the dishes sold (Kasavana and Smith's rule).</li>
                  <li>Profitable: a dish earned at least the average of the dishes sold whose cost is known, weighted by how many of each sold.</li>
                  <li>With one category picked, its dishes are only compared with each other.</li>
                  <li>A dish in two categories counts in both, so the categories' shares can add up to more than 100%.</li>
                </ul>
              </details>
            </section>
            <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section class="app-card min-w-0 p-4" aria-labelledby="mi-best">
                <h2 id="mi-best" class="text-base font-semibold text-slate-900">Best sellers</h2>
                <p class="mb-3 text-sm text-slate-500">By how many sold.</p>
                <RankedBars v-if="bestSellers.length" :rows="bestSellers" label="Best sellers" />
                <p v-else class="text-sm text-slate-600">No dishes were sold in these days.</p>
              </section>
              <section class="app-card min-w-0 p-4" aria-labelledby="mi-profit">
                <h2 id="mi-profit" class="text-base font-semibold text-slate-900">Most profitable</h2>
                <p class="mb-3 text-sm text-slate-500">By gross profit: sales less ingredients, for the dishes whose cost is known.</p>
                <RankedBars v-if="mostProfitable.length" :rows="mostProfitable" label="Most profitable dishes" />
                <p v-else class="text-sm text-slate-600">{{ sold.length ? 'No dish sold with a known cost earned anything.' : 'No dishes were sold in these days.' }}</p>
              </section>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section class="app-card min-w-0 p-4" aria-labelledby="mi-lowest">
            <h2 id="mi-lowest" class="text-base font-semibold text-slate-900">Lowest sellers</h2>
            <p class="mb-3 text-sm text-slate-500">The dishes that sold fewest, of those that sold.</p>
            <ol v-if="lowestSellers.length" class="flex flex-col divide-y divide-slate-100">
              <li v-for="d in lowestSellers" :key="d.product_id" class="flex items-center justify-between gap-3 py-2">
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-slate-900">{{ d.name }}</p>
                  <p class="text-xs text-slate-500">{{ DISH_CLASS[d.class].label }}{{ d.categories.length ? ` · ${d.categories.join(', ')}` : '' }}</p>
                </div>
                <p class="shrink-0 text-right text-sm tabular-nums text-slate-900">
                  <span class="font-semibold">{{ count(d.quantity) }} sold</span>
                  <span class="block text-xs text-slate-500">{{ money(d.sales) }}</span>
                </p>
              </li>
            </ol>
            <p v-else class="text-sm text-slate-600">No dishes were sold in these days.</p>
            <p v-if="unsold.length" class="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              On the menu and none sold:
              {{ unsold.slice(0, 6).map((d) => d.name).join(', ') }}{{ unsold.length > 6 ? `, and ${unsold.length - 6} more` : '' }}.
            </p>
          </section>
          <section class="app-card min-w-0 p-4" aria-labelledby="mi-categories">
            <h2 id="mi-categories" class="text-base font-semibold text-slate-900">Categories</h2>
            <p class="mb-3 text-sm text-slate-500">Every category, whichever is picked above. Pick one to look at its dishes alone.</p>
            <RankedBars v-if="categoryRows.length" :rows="categoryRows" label="Dish sales by category" pickable @pick="pickCategory" />
            <p v-else class="text-sm text-slate-600">No dishes were sold in these days.</p>
          </section>
        </div>

        <section id="mi-dishes" class="app-card min-w-0 scroll-mt-4 p-4" aria-labelledby="mi-dishes-title">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="mi-dishes-title" class="text-base font-semibold text-slate-900">Every dish</h2>
              <p class="text-sm text-slate-500">Sort by any column. Ingredients are priced as they are today.</p>
            </div>
            <div class="no-print flex flex-wrap items-center gap-2">
              <div class="relative">
                <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <label for="mi-search" class="sr-only">Find a dish</label>
                <input
                  id="mi-search"
                  v-model="search"
                  type="search"
                  placeholder="Find a dish or category"
                  class="h-11 w-64 max-w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </div>
              <label for="mi-place" class="sr-only">Place in the matrix</label>
              <select
                id="mi-place"
                v-model="place"
                class="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <option value="">Every place</option>
                <option v-for="c in CLASSES" :key="c" :value="c">{{ DISH_CLASS[c].plural }} ({{ count(classCount[c]) }})</option>
              </select>
            </div>
          </div>
          <p v-if="filtered" class="no-print mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700" role="status">
            Showing {{ count(rows.length) }} of {{ count(dishes.length) }} dishes{{ only ? `: ${only.title.toLocaleLowerCase()}` : '' }}.
            <button type="button" class="inline-flex min-h-[32px] items-center gap-1 font-semibold text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="clearFilters">
              <X class="h-4 w-4" aria-hidden="true" />
              Show every dish
            </button>
          </p>

          <div v-if="rows.length" class="mt-3 overflow-x-auto">
            <table class="w-full min-w-[880px] text-sm">
              <thead class="text-left text-slate-600">
                <tr class="border-b border-slate-200">
                  <th scope="col" class="py-2 pr-3 font-medium" :aria-sort="ariaSort('name')">
                    <button type="button" class="inline-flex items-center gap-1 rounded hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="sortBy('name')">
                      Dish
                      <ChevronUp v-if="sortKey === 'name' && !sortDown" class="h-4 w-4" aria-hidden="true" />
                      <ChevronDown v-else-if="sortKey === 'name'" class="h-4 w-4" aria-hidden="true" />
                      <ArrowUpDown v-else class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" class="py-2 pr-3 font-medium">Place</th>
                  <th v-for="col in COLUMNS" :key="col.key" scope="col" class="py-2 pr-3 text-right font-medium" :aria-sort="ariaSort(col.key)">
                    <button type="button" :title="col.title" class="inline-flex items-center gap-1 rounded hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="sortBy(col.key)">
                      {{ col.label }}
                      <ChevronDown v-if="sortKey === col.key && sortDown" class="h-4 w-4" aria-hidden="true" />
                      <ChevronUp v-else-if="sortKey === col.key" class="h-4 w-4" aria-hidden="true" />
                      <ArrowUpDown v-else class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                <tr v-for="(d, i) in rows" :key="d.product_id" :class="!showAll && i >= PAGE ? 'hidden print:table-row' : ''">
                  <td class="py-2 pr-3">
                    <div class="flex items-center gap-3">
                      <img v-if="d.image_url" :src="d.image_url" alt="" loading="lazy" class="h-9 w-9 shrink-0 rounded-lg bg-slate-100 object-cover" />
                      <span v-else class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800" aria-hidden="true">{{ d.name.slice(0, 1) }}</span>
                      <div class="min-w-0">
                        <NuxtLink v-if="productLink(d)" :to="productLink(d)!" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{{ d.name }}</NuxtLink>
                        <span v-else class="font-medium text-slate-900">{{ d.name }}</span>
                        <span class="block text-xs text-slate-500">{{ d.categories.join(', ') || 'No category' }}{{ d.on_menu ? '' : ' · not on a menu now' }}</span>
                      </div>
                    </div>
                  </td>
                  <td class="py-2 pr-3">
                    <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset" :class="DISH_CLASS[d.class].badge" :title="DISH_CLASS[d.class].hint">{{ DISH_CLASS[d.class].label }}</span>
                  </td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right">
                    <span class="font-medium text-slate-900">{{ count(d.quantity) }}</span>
                    <span v-if="d.change" class="ml-1 inline-flex items-center text-xs" :class="TONE[d.change.tone]">
                      <ArrowUpRight v-if="d.change.direction === 'up'" class="h-3.5 w-3.5" aria-hidden="true" />
                      <ArrowDownRight v-else-if="d.change.direction === 'down'" class="h-3.5 w-3.5" aria-hidden="true" />
                      <span class="sr-only">{{ d.change.direction === 'flat' ? '' : d.change.direction }}</span>
                      {{ d.change.text }}
                    </span>
                    <span v-else-if="d.quantity > 0" class="ml-1 text-xs text-slate-500">new</span>
                  </td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right">
                    <span class="font-medium text-slate-900">{{ money(d.sales) }}</span>
                    <span class="block text-xs text-slate-500">{{ shareOf(d.share) }} of sales</span>
                  </td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ d.average_price !== null ? money(d.average_price) : '—' }}</td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right" :class="d.unit_cost === null ? 'text-amber-800' : 'text-slate-700'">{{ d.unit_cost !== null ? money(d.unit_cost) : 'Not set' }}</td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right font-medium" :class="(d.unit_margin ?? 0) < 0 ? 'text-red-700' : 'text-slate-900'">{{ d.unit_margin !== null ? money(d.unit_margin) : '—' }}</td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right text-slate-700">{{ d.margin_percent !== null ? `${Math.round(d.margin_percent)}%` : '—' }}</td>
                  <td class="whitespace-nowrap py-2 pr-3 text-right font-medium" :class="(d.gross_profit ?? 0) < 0 ? 'text-red-700' : 'text-slate-900'">{{ d.gross_profit !== null ? money(d.gross_profit) : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="mt-3 text-sm text-slate-600">{{ dishes.length ? 'No dish fits what you picked.' : 'No dishes were sold in these days, and none is on a menu.' }}</p>
          <button v-if="!showAll && rows.length > PAGE" type="button" class="btn-outline no-print mt-3" @click="showAll = true">
            Show all {{ count(rows.length) }} dishes
          </button>
        </section>
      </div>
    </template>
  </div>
</template>

<style>
/* Print the page alone: no menu, no buttons, each card kept whole where it fits. */
@media print {
  body * {
    visibility: hidden !important;
  }
  #menu-intelligence,
  #menu-intelligence * {
    visibility: visible !important;
  }
  #menu-intelligence {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    padding: 0;
  }
  #menu-intelligence .no-print {
    display: none !important;
  }
  #menu-intelligence section > ul > li,
  #menu-intelligence tr {
    break-inside: avoid;
  }
}
</style>
