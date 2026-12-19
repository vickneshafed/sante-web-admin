<script setup lang="ts">
// Every order the app's customers placed, whatever became of it, and who placed it: what they bought, where, how it was
// paid for and whether the money came in. The customer's name opens their own page, and the order number its payment.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import CustomPagination from '@/components/custom/CustomPagination.vue'
import type { TransactionCounts, TransactionList, TransactionRow } from '@/types/crm'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | CRM - Customer Transactions` })

const LISTS: { key: TransactionList; label: string; hint: string; count: keyof TransactionCounts }[] = [
  { key: '', label: 'All', hint: 'Every order the app’s customers placed', count: 'total' },
  { key: 'paid', label: 'Paid', hint: 'The payment went through', count: 'paid' },
  { key: 'unpaid', label: 'Not paid', hint: 'Waiting for the payment', count: 'unpaid' },
  { key: 'failed', label: 'Payment failed', hint: 'The payment did not go through', count: 'failed' },
  { key: 'refunded', label: 'Refunded', hint: 'Paid, then given back', count: 'refunded' },
  { key: 'cancelled', label: 'Cancelled', hint: 'The order was cancelled', count: 'cancelled' },
  { key: 'check', label: 'Needs checking', hint: 'App payments of the last 7 days to check with the bank', count: 'check' },
]
const PAGE_SIZES = [25, 50, 100]

const route = useRoute()
const router = useRouter()
const { listTransactions } = useCrm()

// The address keeps the view, so coming back from a customer's page lands on the same list, days, search and page.
const asked = (key: string) => {
  const value = route.query[key]
  return String((Array.isArray(value) ? value[0] : value) ?? '')
}
const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text)
const list = ref<TransactionList>(LISTS.find((l) => l.key === asked('list'))?.key ?? '')
const search = ref(asked('q').trim()) // what was typed, once the typing stopped
const typed = ref(search.value)
const from = ref(isDay(asked('from')) ? asked('from') : '')
const to = ref(isDay(asked('to')) ? asked('to') : '')
const page = ref(Math.max(1, Math.floor(Number(asked('page'))) || 1))
const pageSize = ref(PAGE_SIZES[0])

const rows = ref<TransactionRow[]>([])
const counts = ref<TransactionCounts | null>(null)
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref('')

// Only the newest request may fill the table: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await listTransactions({
      list: list.value || undefined,
      search: search.value || undefined,
      from: from.value || undefined,
      to: to.value || undefined,
      page: page.value,
      page_size: pageSize.value,
    })
    if (mine !== request) return
    rows.value = res.data
    counts.value = res.counts
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.total_pages)
    error.value = ''
    // An old link can ask for a page that is no longer there: go to the last one that is.
    if (page.value > totalPages.value) page.value = totalPages.value
  } catch (e) {
    if (mine === request) error.value = crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}

const remember = () =>
  router.replace({
    query: {
      ...(list.value && { list: list.value }),
      ...(search.value && { q: search.value }),
      ...(from.value && { from: from.value }),
      ...(to.value && { to: to.value }),
      ...(page.value > 1 && { page: String(page.value) }),
    },
  })

// A new filter starts again from the first page. Changing the page then loads; if it was already 1, load here.
watch([list, search, from, to, pageSize], () => {
  if (page.value === 1) {
    remember()
    load()
  } else page.value = 1
})
watch(page, () => {
  remember()
  load()
})

let typing: ReturnType<typeof setTimeout> | undefined
watch(typed, (value) => {
  clearTimeout(typing)
  typing = setTimeout(() => (search.value = value.trim()), 400)
})

onMounted(load)
onBeforeUnmount(() => {
  request++
  clearTimeout(typing)
})

const narrowed = computed(() => !!(list.value || search.value || from.value || to.value))
const showAll = () => {
  typed.value = ''
  search.value = ''
  from.value = ''
  to.value = ''
  list.value = ''
}

// The whole row opens the customer, except when the click was on a link or was the end of selecting text. A deleted
// account has no page.
const open = (event: MouseEvent, row: TransactionRow) => {
  if (row.customer_deleted || (event.target as HTMLElement).closest('a') || window.getSelection()?.toString()) return
  navigateTo(`/crm/customers/${row.customer_id}`)
}
</script>

<template>
  <div class="min-h-full w-full p-4 pb-16 sm:p-6 lg:p-8">
    <PageHeader />

    <!-- Quick lists -->
    <div class="mt-5 flex flex-wrap gap-2" role="group" aria-label="Quick lists">
      <button
        v-for="l in LISTS"
        :key="l.key"
        type="button"
        class="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
        :class="list === l.key ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'"
        :aria-pressed="list === l.key"
        :title="l.hint"
        @click="list = l.key"
      >
        {{ l.label }}
        <span v-if="counts" class="text-[13px] font-normal tabular-nums" :class="list === l.key ? 'text-white/85' : 'text-slate-500'">
          {{ counts[l.count].toLocaleString() }}
        </span>
      </button>
    </div>

    <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div class="flex flex-wrap items-center gap-3 px-4 py-3">
        <label class="relative w-full sm:w-80">
          <span class="sr-only">Search transactions</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            v-model="typed"
            type="text"
            maxlength="100"
            placeholder="Search order, receipt or customer"
            class="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <button v-if="typed" type="button" class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" aria-label="Clear the search" @click="typed = ''">
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </label>
        <label class="flex items-center gap-2 text-sm text-slate-600">
          From
          <input v-model="from" type="date" :max="to || undefined" class="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
        </label>
        <label class="flex items-center gap-2 text-sm text-slate-600">
          To
          <input v-model="to" type="date" :min="from || undefined" class="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
        </label>
        <button v-if="from || to" type="button" class="text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="from = to = ''">Any day</button>
        <p class="ml-auto text-right text-sm tabular-nums text-slate-600" aria-live="polite">
          <template v-if="counts">
            {{ crmCount(total, 'transaction') }}
            <span class="block text-xs text-slate-500">Paid {{ crmMoney(counts.paid_amount) }} from {{ crmCount(counts.paid, 'order') }}</span>
          </template>
        </p>
      </div>

      <p v-if="error" role="alert" class="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        Could not load the transactions: {{ error }}
        <button type="button" class="ml-1 font-medium underline" @click="load">Try again</button>
      </p>

      <div class="overflow-x-auto border-t border-slate-200" :aria-busy="loading">
        <table class="w-full min-w-[1000px] text-left text-sm">
          <caption class="sr-only">Transactions</caption>
          <thead class="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" class="py-3 pl-4 pr-3">Order</th>
              <th scope="col" class="px-3 py-3">Customer</th>
              <th scope="col" class="px-3 py-3">What they bought</th>
              <th scope="col" class="px-3 py-3">Outlet</th>
              <th scope="col" class="px-3 py-3">Payment</th>
              <th scope="col" class="px-3 py-3 text-right">Total</th>
              <th scope="col" class="py-3 pl-3 pr-4">Status</th>
            </tr>
          </thead>
          <tbody v-if="loading && !rows.length">
            <tr v-for="n in 8" :key="n" class="border-b border-slate-100 last:border-0">
              <td colspan="7" class="px-4 py-3"><Skeleton class="h-9 w-full" /></td>
            </tr>
          </tbody>
          <tbody v-else :class="{ 'opacity-60': loading }">
            <tr
              v-for="r in rows"
              :key="r.id"
              class="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
              :class="{ 'cursor-pointer': !r.customer_deleted }"
              @click="open($event, r)"
            >
              <td class="whitespace-nowrap py-3 pl-4 pr-3">
                <NuxtLink :to="`/crm/transactions/${r.id}`" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                  {{ r.order_number || 'Order' }}
                </NuxtLink>
                <span class="block text-xs text-slate-500">{{ crmDateTime(r.order_date) || '—' }}</span>
                <span v-if="r.receipt_number" class="block text-xs text-slate-400">Receipt {{ r.receipt_number }}</span>
              </td>
              <td class="max-w-[260px] px-3 py-3">
                <span v-if="r.customer_deleted" class="text-slate-500">Deleted account</span>
                <template v-else>
                  <NuxtLink :to="`/crm/customers/${r.customer_id}`" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                    {{ r.customer_name || 'No name' }}
                  </NuxtLink>
                  <span v-if="!r.email_verified" class="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">Not verified</span>
                  <span class="block truncate text-xs text-slate-500">{{ [r.customer_phone, r.customer_email].filter(Boolean).join(' · ') || 'No contact details' }}</span>
                </template>
              </td>
              <td class="min-w-[180px] max-w-[300px] px-3 py-3 text-slate-700">
                <span v-if="r.items.length" class="block break-words" :title="crmItems(r.items, r.items.length)">{{ crmItems(r.items) }}</span>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="max-w-[200px] px-3 py-3 text-slate-700">
                <span class="block truncate" :title="r.outlet_name">{{ r.outlet_name || '—' }}</span>
                <span class="block text-xs text-slate-500">{{ crmWords(r.order_type) }}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-700">
                {{ crmPayment(r.payment_method) || '—' }}
                <span v-if="r.voucher_discount > 0" class="block text-xs text-slate-500">Voucher took off {{ crmMoney(r.voucher_discount) }}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-900">{{ crmMoney(r.total) }}</td>
              <td class="py-3 pl-3 pr-4">
                <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="crmOrder(r).cls">{{ crmOrder(r).label }}</span>
                <NuxtLink
                  v-if="r.attention"
                  :to="`/crm/transactions/${r.id}`"
                  class="mt-1 flex w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  :class="CRM_ATTENTION[r.attention].cls"
                  :title="CRM_ATTENTION[r.attention].why"
                >
                  {{ CRM_ATTENTION[r.attention].label }}
                </NuxtLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!loading && !rows.length && !error" class="px-6 py-14 text-center">
        <p class="text-sm font-medium text-slate-800">
          {{ list === 'check' && !search && !from && !to ? 'No app payment of the last 7 days needs checking.' : narrowed ? 'No transaction matches.' : 'No customer has placed an order yet. Orders from the app show up here.' }}
        </p>
        <button v-if="narrowed" type="button" class="mt-2 text-sm font-medium text-primary hover:underline" @click="showAll">Show every transaction</button>
      </div>

      <div v-if="total > PAGE_SIZES[0]" class="border-t border-slate-200 px-2 py-3">
        <CustomPagination
          class="!mt-0"
          :current-page="page"
          :total-pages="totalPages"
          :page-size="pageSize"
          :page-sizes="PAGE_SIZES"
          @page-change="page = $event"
          @page-size-change="pageSize = $event"
        />
      </div>
    </div>
  </div>
</template>
