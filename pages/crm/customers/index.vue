<script setup lang="ts">
// Everyone who signed up in the app: who they are, whether their email is verified, what they bought and the
// vouchers they hold. A row opens the customer's own page.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import CustomPagination from '@/components/custom/CustomPagination.vue'
import type { CustomerList, CustomerRow, CustomerSort, CustomerSummary } from '@/types/crm'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | CRM - Customers` })

const LISTS: { key: CustomerList; label: string; hint: string }[] = [
  { key: '', label: 'Everyone', hint: 'Every customer who signed up in the app' },
  { key: 'verified', label: 'Verified', hint: 'Confirmed their email address' },
  { key: 'unverified', label: 'Not verified', hint: 'Signed up, but has not confirmed their email address' },
  { key: 'new', label: 'Joined this month', hint: 'Signed up since the 1st of this month' },
  { key: 'no_orders', label: 'Not bought yet', hint: 'Has not paid for an order' },
  { key: 'vouchers', label: 'Has vouchers', hint: 'Holds a voucher they can still use' },
]
const SORTS: { key: CustomerSort; label: string }[] = [
  { key: 'joined', label: 'Newest first' },
  { key: 'name', label: 'Name, A to Z' },
  { key: 'spend', label: 'Spent the most' },
  { key: 'orders', label: 'Most orders' },
  { key: 'last_order', label: 'Ordered most recently' },
  { key: 'points', label: 'Most points' },
  { key: 'vouchers', label: 'Most unused vouchers' },
]
const PAGE_SIZES = [25, 50, 100]

const route = useRoute()
const router = useRouter()
const { listCustomers, getCustomerSummary } = useCrm()

// The address keeps the view, so coming back from a customer's page lands on the same list, search and page.
const asked = (key: string) => {
  const value = route.query[key]
  return String((Array.isArray(value) ? value[0] : value) ?? '')
}
const list = ref<CustomerList>(LISTS.find((l) => l.key === asked('list'))?.key ?? '')
const sort = ref<CustomerSort>(SORTS.find((s) => s.key === asked('sort'))?.key ?? 'joined')
const search = ref(asked('q').trim()) // what was typed, once the typing stopped
const typed = ref(search.value)
const page = ref(Math.max(1, Math.floor(Number(asked('page'))) || 1))
const pageSize = ref(PAGE_SIZES[0])

const customers = ref<CustomerRow[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref('')
const summary = ref<CustomerSummary | null>(null)

// Only the newest request may fill the table: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await listCustomers({
      list: list.value || undefined,
      search: search.value || undefined,
      sort: sort.value,
      page: page.value,
      page_size: pageSize.value,
    })
    if (mine !== request) return
    customers.value = res.data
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

// The counts are a nicety: without them the lists still work, so a failure here is not shown.
const loadSummary = async () => {
  try {
    summary.value = await getCustomerSummary()
  } catch {
    summary.value = null
  }
}

const remember = () =>
  router.replace({
    query: {
      ...(list.value && { list: list.value }),
      ...(search.value && { q: search.value }),
      ...(sort.value !== 'joined' && { sort: sort.value }),
      ...(page.value > 1 && { page: String(page.value) }),
    },
  })

// A new filter starts again from the first page. Changing the page then loads; if it was already 1, load here.
watch([list, search, sort, pageSize], () => {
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

onMounted(() => {
  load()
  loadSummary()
})
onBeforeUnmount(() => {
  request++
  clearTimeout(typing)
})

const narrowed = computed(() => !!(list.value || search.value))
const showAll = () => {
  typed.value = ''
  search.value = ''
  list.value = ''
}

// The whole row opens the customer, except when the click was on the name's own link or was the end of selecting text.
const open = (event: MouseEvent, customer: CustomerRow) => {
  if ((event.target as HTMLElement).closest('a') || window.getSelection()?.toString()) return
  navigateTo(`/crm/customers/${customer.id}`)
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
        <span v-if="summary" class="text-[13px] font-normal tabular-nums" :class="list === l.key ? 'text-white/85' : 'text-slate-500'">
          {{ summary[l.key || 'everyone'].toLocaleString() }}
        </span>
      </button>
    </div>

    <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div class="flex flex-wrap items-center gap-3 px-4 py-3">
        <label class="relative w-full sm:w-80">
          <span class="sr-only">Search customers</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            v-model="typed"
            type="text"
            maxlength="100"
            placeholder="Search name, email or phone"
            class="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <button v-if="typed" type="button" class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" aria-label="Clear the search" @click="typed = ''">
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </label>
        <label class="flex items-center gap-2 text-sm text-slate-600">
          Sort
          <select v-model="sort" class="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option v-for="s in SORTS" :key="s.key" :value="s.key">{{ s.label }}</option>
          </select>
        </label>
        <p class="ml-auto text-sm tabular-nums text-slate-600" aria-live="polite">{{ loading && !customers.length ? '' : crmCount(total, 'customer') }}</p>
      </div>

      <p v-if="error" role="alert" class="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        Could not load the customers: {{ error }}
        <button type="button" class="ml-1 font-medium underline" @click="load">Try again</button>
      </p>

      <div class="overflow-x-auto border-t border-slate-200" :aria-busy="loading">
        <table class="w-full min-w-[920px] text-left text-sm">
          <caption class="sr-only">Customers</caption>
          <thead class="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" class="py-3 pl-4 pr-3">Customer</th>
              <th scope="col" class="px-3 py-3">Email</th>
              <th scope="col" class="px-3 py-3">Loyalty</th>
              <th scope="col" class="px-3 py-3">Vouchers</th>
              <th scope="col" class="px-3 py-3 text-right">Orders</th>
              <th scope="col" class="px-3 py-3 text-right">Spend</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3">Last order</th>
              <th scope="col" class="py-3 pl-3 pr-4">Joined</th>
            </tr>
          </thead>
          <tbody v-if="loading && !customers.length">
            <tr v-for="n in 8" :key="n" class="border-b border-slate-100 last:border-0">
              <td colspan="8" class="px-4 py-3"><Skeleton class="h-9 w-full" /></td>
            </tr>
          </tbody>
          <tbody v-else :class="{ 'opacity-60': loading }">
            <tr v-for="c in customers" :key="c.id" class="cursor-pointer border-b border-slate-100 align-top last:border-0 hover:bg-slate-50" @click="open($event, c)">
              <td class="max-w-[280px] py-3 pl-4 pr-3">
                <NuxtLink :to="`/crm/customers/${c.id}`" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                  {{ crmName(c) }}
                </NuxtLink>
                <span v-if="c.is_vip" class="ml-1.5 rounded-full bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200">VIP</span>
                <span class="block truncate text-xs text-slate-500">{{ [c.phone_number, c.email].filter(Boolean).join(' · ') || 'No contact details' }}</span>
              </td>
              <td class="px-3 py-3">
                <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="crmAccount(c).cls">{{ crmAccount(c).label }}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-700">
                {{ c.tier_name || 'No tier' }}
                <span class="block text-xs tabular-nums text-slate-500">{{ crmCount(c.points, 'point') }}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 tabular-nums">
                <span :class="c.vouchers_unused ? 'text-slate-900' : 'text-slate-400'">{{ c.vouchers_unused ? `${c.vouchers_unused.toLocaleString()} unused` : 'None unused' }}</span>
                <span class="block text-xs text-slate-500">of {{ c.vouchers.toLocaleString() }} given</span>
              </td>
              <td class="px-3 py-3 text-right tabular-nums text-slate-700">{{ c.orders.toLocaleString() }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-700">{{ crmMoney(c.spend) }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-700">
                <template v-if="c.last_order_at">
                  {{ crmDate(c.last_order_at) }}
                  <span class="block text-xs text-slate-400">{{ crmAgo(c.last_order_at) }}</span>
                </template>
                <span v-else class="text-slate-400">Never</span>
              </td>
              <td class="whitespace-nowrap py-3 pl-3 pr-4 text-slate-700">{{ crmDate(c.created_at) || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!loading && !customers.length && !error" class="px-6 py-14 text-center">
        <p class="text-sm font-medium text-slate-800">{{ narrowed ? 'No customer matches.' : 'No customers yet. People who sign up in the app show up here.' }}</p>
        <button v-if="narrowed" type="button" class="mt-2 text-sm font-medium text-primary hover:underline" @click="showAll">Show everyone</button>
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
