<script setup lang="ts">
// The vouchers customers hold: one customer's when `customerId` is given, everyone's when it is not. Unused ones can
// still be redeemed, used ones show when, expired ones passed their last day first.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import CustomPagination from '@/components/custom/CustomPagination.vue'
import type { WalletCounts, WalletRow, WalletStatus } from '@/types/crm'

const props = defineProps<{ customerId?: string }>()

const STATUSES: { key: WalletStatus | ''; label: string; count: keyof WalletCounts }[] = [
  { key: '', label: 'All', count: 'total' },
  { key: 'unused', label: 'Unused', count: 'unused' },
  { key: 'used', label: 'Used', count: 'used' },
  { key: 'expired', label: 'Expired', count: 'expired' },
]
const PAGE_SIZES = [25, 50, 100]

const { listWallet } = useCrm()

const rows = ref<WalletRow[]>([])
const counts = ref<WalletCounts | null>(null)
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref('')

const status = ref<WalletStatus | ''>('')
const typed = ref('')
const search = ref('') // what was typed, once the typing stopped
const page = ref(1)
const pageSize = ref(PAGE_SIZES[0])

// Only the newest request may fill the table: an older, slower answer must not overwrite it.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await listWallet({
      customer_id: props.customerId || undefined,
      status: status.value || undefined,
      search: search.value || undefined,
      page: page.value,
      page_size: pageSize.value,
    })
    if (mine !== request) return
    rows.value = res.data
    counts.value = res.counts
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.total_pages)
    error.value = ''
  } catch (e) {
    if (mine === request) error.value = crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}

// A new filter starts again from the first page. Changing the page then loads; if it was already 1, load here.
watch([status, search, pageSize, () => props.customerId], () => {
  if (page.value === 1) load()
  else page.value = 1
})
watch(page, load)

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

const columns = computed(() => (props.customerId ? 5 : 6))
const empty = computed(() => {
  if (search.value) return 'No voucher matches that search.'
  if (status.value) return `No ${status.value} vouchers.`
  return props.customerId ? 'They have not been given a voucher yet.' : 'No customer has been given a voucher yet.'
})
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Vouchers" :aria-busy="loading">
    <div class="flex flex-wrap items-center gap-3 px-4 py-3">
      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Voucher status">
        <button
          v-for="s in STATUSES"
          :key="s.key"
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
          :class="status === s.key ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'"
          :aria-pressed="status === s.key"
          @click="status = s.key"
        >
          {{ s.label }}
          <span v-if="counts" class="text-[13px] font-normal tabular-nums" :class="status === s.key ? 'text-white/85' : 'text-slate-500'">{{ counts[s.count].toLocaleString() }}</span>
        </button>
      </div>

      <label v-if="!customerId" class="relative ml-auto w-full sm:w-80">
        <span class="sr-only">Search vouchers</span>
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          v-model="typed"
          type="text"
          maxlength="100"
          placeholder="Search voucher, code or customer"
          class="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-1 focus:ring-primary"
        />
        <button v-if="typed" type="button" class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" aria-label="Clear the search" @click="typed = ''">
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </label>
    </div>

    <p v-if="error" role="alert" class="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      Could not load the vouchers: {{ error }}
      <button type="button" class="ml-1 font-medium underline" @click="load">Try again</button>
    </p>

    <div class="overflow-x-auto border-t border-slate-200">
      <table class="w-full text-left text-sm" :class="customerId ? 'min-w-[640px]' : 'min-w-[860px]'">
        <caption class="sr-only">Vouchers customers hold</caption>
        <thead class="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th v-if="!customerId" scope="col" class="px-4 py-3">Customer</th>
            <th scope="col" class="px-4 py-3">Voucher</th>
            <th scope="col" class="px-4 py-3">Code</th>
            <th scope="col" class="whitespace-nowrap px-4 py-3">Received</th>
            <th scope="col" class="whitespace-nowrap px-4 py-3">Valid until</th>
            <th scope="col" class="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody v-if="loading && !rows.length">
          <tr v-for="n in 5" :key="n" class="border-b border-slate-100 last:border-0">
            <td :colspan="columns" class="px-4 py-3"><Skeleton class="h-5 w-full" /></td>
          </tr>
        </tbody>
        <tbody v-else :class="{ 'opacity-60': loading }">
          <tr v-for="row in rows" :key="row.id" class="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50">
            <td v-if="!customerId" class="max-w-[260px] px-4 py-3">
              <NuxtLink :to="`/crm/customers/${row.customer_id}`" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                {{ row.customer_name || 'No name' }}
              </NuxtLink>
              <span v-if="!row.email_verified" class="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">Not verified</span>
              <span class="block truncate text-xs text-slate-500">{{ [row.customer_phone, row.customer_email].filter(Boolean).join(' · ') }}</span>
            </td>
            <td class="max-w-[280px] px-4 py-3">
              <span class="block break-words font-medium text-slate-900">{{ row.name || 'Unnamed voucher' }}</span>
              <span class="block text-xs text-slate-500">{{ crmWords(row.voucher_type) }}</span>
            </td>
            <td class="px-4 py-3">
              <code v-if="row.code" class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">{{ row.code }}</code>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-slate-600">{{ crmDate(row.received_at) || '—' }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-slate-600">{{ crmDate(row.valid_to) || '—' }}</td>
            <td class="px-4 py-3">
              <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="CRM_WALLET[row.status]?.cls">{{ CRM_WALLET[row.status]?.label ?? row.status }}</span>
              <span v-if="row.status === 'used' && row.used_at" class="mt-1 block whitespace-nowrap text-xs text-slate-500">{{ crmDateTime(row.used_at) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="!loading && !rows.length && !error" class="px-6 py-12 text-center text-sm font-medium text-slate-700">{{ empty }}</p>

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
  </section>
</template>
