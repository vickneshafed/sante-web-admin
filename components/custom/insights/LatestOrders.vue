<script setup lang="ts">
// The latest orders of the days in view, whatever became of them. Search by order number, outlet or type, keep one
// status, and page through them. An order opens its page when the person may see transactions.
import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-vue-next'
import { useEventListener } from '@vueuse/core'
import { NuxtLink } from '#components'
import { CHANNEL, ORDER_STATE, ORDER_TYPE, money } from '~/utils/insights'
import type { InsightOrderState, InsightRecentOrder } from '@/types/insights'

/** `view` names the days and the outlet these orders are of: when it changes, this is another list. */
const props = defineProps<{ orders: InsightRecentOrder[]; canOpen: boolean; view: string }>()
const PER_PAGE = 6

const search = ref('')
const state = ref<'' | InsightOrderState>('')
const page = ref(1)

const counts = computed(() => {
  const c: Partial<Record<InsightOrderState, number>> = {}
  for (const o of props.orders) c[o.state] = (c[o.state] ?? 0) + 1
  return c
})
const states = computed(() => (Object.keys(ORDER_STATE) as InsightOrderState[]).filter((s) => counts.value[s]))

// A state this page has no name for yet still shows, as it was sent.
const stateOf = (o: InsightRecentOrder) => ORDER_STATE[o.state] ?? { label: o.state, cls: 'bg-slate-100 text-slate-700 ring-slate-200' }
const kindOf = (o: InsightRecentOrder) => `${ORDER_TYPE[o.order_type] ?? 'Not set'} · ${CHANNEL[o.channel] ?? o.channel}`

const wordsOf = (o: InsightRecentOrder) =>
  [o.order_number, o.outlet_name, CHANNEL[o.channel] ?? o.channel, ORDER_TYPE[o.order_type] ?? o.order_type, money(o.total), stateOf(o).label]
    .join(' ')
    .toLowerCase()
const found = computed(() => {
  const q = search.value.trim().toLowerCase()
  return props.orders.filter((o) => (!state.value || o.state === state.value) && (!q || wordsOf(o).includes(q)))
})
const pages = computed(() => Math.max(1, Math.ceil(found.value.length / PER_PAGE)))
const shown = computed(() => found.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
// While it is paged through, the table keeps the height of its tallest page, so the buttons stay under the pointer on
// a short last page. A new width or a new number of pages lets it go: the rows are not as tall any more.
const table = ref<HTMLElement>()
const tallest = ref(0)
useEventListener('resize', () => (tallest.value = 0))
// What the person's own acts change is said aloud; the look every two minutes says nothing here.
const said = ref('')
const go = (step: number) => {
  const to = page.value + step
  if (to < 1 || to > pages.value) return
  tallest.value = Math.max(tallest.value, table.value?.offsetHeight ?? 0)
  page.value = to
  said.value = `Page ${to} of ${pages.value}`
}
// Another list starts on its first page: a search, a status, other days or another outlet.
watch([search, state, () => props.view], () => {
  page.value = 1
  tallest.value = 0
})
watch(() => props.orders, () => (said.value = ''))
// A refresh keeps the page being read, unless there are now fewer pages than that.
watch(pages, (n) => {
  if (page.value > n) page.value = n
  tallest.value = 0
})
// A status that is gone after a refresh shows every order again.
watch(states, (list) => {
  if (state.value && !list.includes(state.value)) state.value = ''
})

const plural = (n: number) => `${n.toLocaleString('en-MY')} ${n === 1 ? 'order' : 'orders'}`
const counted = computed(() =>
  found.value.length === props.orders.length ? plural(props.orders.length) : `${found.value.length.toLocaleString('en-MY')} of ${plural(props.orders.length)}`,
)
const tell = () => nextTick(() => (said.value = counted.value))
const time = (iso: string) =>
  new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(iso))
const link = (id: string) => (props.canOpen ? `/finance/transaction/details?id=${encodeURIComponent(id)}` : '')
const clear = () => {
  search.value = ''
  state.value = ''
  tell()
  // The button that was pressed goes with its message: the keyboard goes to the list's heading, however it was pressed.
  // Not to the search field, which on a phone would bring up the keyboard over the list just asked for.
  nextTick(() => document.getElementById('cc-recent')?.focus())
}

const field = 'h-11 rounded-full border-0 bg-slate-100 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
const pager = 'inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition-colors duration-200 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 aria-disabled:cursor-not-allowed aria-disabled:text-slate-300 aria-disabled:hover:bg-transparent motion-reduce:transition-none'
</script>

<template>
  <section class="home-card flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby="cc-recent">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="cc-recent" tabindex="-1" class="text-base font-semibold text-slate-900 focus:outline-none">Latest orders</h2>
        <p class="text-sm text-slate-600">{{ orders.length ? `The last ${plural(orders.length)} of these days, paid or not.` : 'The last orders of these days, paid or not.' }}</p>
      </div>
      <div v-if="orders.length" class="no-print flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <!-- Sharing a row, the search takes the room the list leaves; each on a row of its own, both fill it. -->
        <div class="relative min-w-[9rem] flex-1 grow-[9999] sm:w-60 sm:flex-none">
          <label for="cc-order-search" class="sr-only">Search the latest orders</label>
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
          <input id="cc-order-search" v-model="search" type="search" placeholder="Search" autocomplete="off" :class="[field, 'w-full pl-10 pr-4 placeholder:text-slate-600']" @input="tell" />
        </div>
        <div class="relative grow sm:grow-0">
          <label for="cc-order-state" class="sr-only">Status</label>
          <select id="cc-order-state" v-model="state" :class="[field, 'w-full cursor-pointer appearance-none pl-4 pr-9 font-medium']" @change="tell">
            <option value="">All ({{ orders.length }})</option>
            <option v-for="s in states" :key="s" :value="s">{{ ORDER_STATE[s].label }} ({{ counts[s] }})</option>
          </select>
          <ChevronDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
        </div>
      </div>
    </div>

    <p v-if="!orders.length" class="mt-4 text-sm text-slate-600">No orders in these days.</p>
    <template v-else>
      <div v-if="found.length" ref="table" class="mt-3" :style="tallest ? { minHeight: `${tallest}px` } : undefined">
        <table class="w-full table-fixed text-sm">
          <thead class="text-left text-xs text-slate-500">
            <tr class="border-b border-slate-200">
              <th scope="col" class="py-2 pr-3 font-medium">Order</th>
              <th scope="col" class="hidden w-[28%] py-2 pr-3 font-medium md:table-cell">Outlet<span class="2xl:hidden"> and type</span></th>
              <th scope="col" class="hidden w-[18%] py-2 pr-3 font-medium 2xl:table-cell">Type</th>
              <th scope="col" class="w-32 py-2 text-right font-medium sm:w-28 sm:pr-3"><span class="sm:hidden">Total and status</span><span class="hidden sm:inline">Total</span></th>
              <th scope="col" class="hidden w-32 py-2 font-medium sm:table-cell">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="o in shown" :key="o.id">
              <!-- The whole cell opens the order: a finger needs more than the height of its number. -->
              <td class="pr-3 align-top">
                <component
                  :is="link(o.id) ? NuxtLink : 'div'"
                  :to="link(o.id) || undefined"
                  class="group block rounded py-2.5"
                  :class="link(o.id) ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600' : ''"
                >
                  <span class="block break-all font-semibold text-slate-900 underline-offset-2" :class="link(o.id) ? 'group-hover:underline' : ''">{{ o.order_number || 'No number' }}</span>
                  <!-- Where the outlet and the type have no column, they sit under the number. -->
                  <span class="block break-words text-xs text-slate-500">
                    {{ time(o.order_date) }}<span class="md:hidden">{{ o.outlet_name ? ` · ${o.outlet_name}` : '' }}</span>
                    <span class="block md:hidden">{{ kindOf(o) }}</span>
                  </span>
                </component>
              </td>
              <!-- Until there is room for a column of its own, the type sits under the outlet: the order number keeps its width. -->
              <td class="hidden break-words py-2.5 pr-3 align-top text-slate-700 md:table-cell">
                {{ o.outlet_name || '—' }}
                <span class="block text-xs text-slate-500 2xl:hidden">{{ kindOf(o) }}</span>
              </td>
              <td class="hidden py-2.5 pr-3 align-top text-slate-700 2xl:table-cell">
                {{ ORDER_TYPE[o.order_type] ?? 'Not set' }}
                <span class="block text-xs text-slate-500">{{ CHANNEL[o.channel] ?? o.channel }}</span>
              </td>
              <td class="whitespace-nowrap py-2.5 text-right align-top font-medium tabular-nums text-slate-900 sm:pr-3">
                {{ money(o.total) }}
                <span class="mt-1 block sm:hidden">
                  <span class="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset" :class="stateOf(o).cls">{{ stateOf(o).label }}</span>
                </span>
              </td>
              <td class="hidden py-2.5 align-top sm:table-cell">
                <span class="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset" :class="stateOf(o).cls">{{ stateOf(o).label }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
        <p>No order matches.</p>
        <button type="button" class="btn-outline" @click="clear">Show every order</button>
      </div>

      <div class="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-sm text-slate-600">
        <p>{{ counted }}</p>
        <div v-if="pages > 1" class="flex items-center gap-1">
          <!-- Off, not disabled, at either end: a disabled button would drop the keyboard to the top of the page. -->
          <span class="mr-1 tabular-nums">Page {{ page }} of {{ pages }}</span>
          <button type="button" :class="[pager, 'no-print']" :aria-disabled="page === 1" aria-label="Previous page" @click="go(-1)">
            <ChevronLeft class="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" :class="[pager, 'no-print']" :aria-disabled="page === pages" aria-label="Next page" @click="go(1)">
            <ChevronRight class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <!-- A search, a status or a page turned is said here; the count and the page on screen change quietly. -->
        <p class="sr-only" role="status">{{ said }}</p>
      </div>
    </template>
  </section>
</template>
