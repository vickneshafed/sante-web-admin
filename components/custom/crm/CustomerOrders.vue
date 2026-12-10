<script setup lang="ts">
// One customer's orders, newest first, whatever became of them.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Skeleton } from '@/components/ui/skeleton'
import CustomPagination from '@/components/custom/CustomPagination.vue'
import type { CustomerOrder } from '@/types/crm'

const props = defineProps<{ customerId: string }>()

const PAGE_SIZES = [25, 50, 100]
const { listCustomerOrders } = useCrm()

const orders = ref<CustomerOrder[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref('')
const page = ref(1)
const pageSize = ref(PAGE_SIZES[0])

// Only the newest request may fill the table.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await listCustomerOrders(props.customerId, page.value, pageSize.value)
    if (mine !== request) return
    orders.value = res.data
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.total_pages)
    error.value = ''
  } catch (e) {
    if (mine === request) error.value = crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}

watch([pageSize, () => props.customerId], () => {
  if (page.value === 1) load()
  else page.value = 1
})
watch(page, load)
onMounted(load)
onBeforeUnmount(() => request++)
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Orders" :aria-busy="loading">
    <p v-if="error" role="alert" class="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      Could not load the orders: {{ error }}
      <button type="button" class="ml-1 font-medium underline" @click="load">Try again</button>
    </p>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[640px] text-left text-sm">
        <caption class="sr-only">Orders</caption>
        <thead class="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Order</th>
            <th scope="col" class="px-4 py-3">Date</th>
            <th scope="col" class="px-4 py-3">Outlet</th>
            <th scope="col" class="px-4 py-3">Status</th>
            <th scope="col" class="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody v-if="loading && !orders.length">
          <tr v-for="n in 4" :key="n" class="border-b border-slate-100 last:border-0">
            <td colspan="5" class="px-4 py-3"><Skeleton class="h-5 w-full" /></td>
          </tr>
        </tbody>
        <tbody v-else :class="{ 'opacity-60': loading }">
          <tr v-for="o in orders" :key="o.id" class="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50">
            <td class="px-4 py-3">
              <span class="font-medium text-slate-900">{{ o.order_number || '—' }}</span>
              <span class="block text-xs text-slate-500">{{ [crmWords(o.order_type), crmPayment(o.payment_method)].filter(Boolean).join(' · ') }}</span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-slate-600">{{ crmDateTime(o.order_date) || '—' }}</td>
            <td class="max-w-[220px] truncate px-4 py-3 text-slate-600" :title="o.outlet_name">{{ o.outlet_name || '—' }}</td>
            <td class="px-4 py-3">
              <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="crmOrder(o).cls">{{ crmOrder(o).label }}</span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900">
              {{ crmMoney(o.total) }}
              <span v-if="o.voucher_discount > 0" class="block text-xs text-slate-500">Voucher took off {{ crmMoney(o.voucher_discount) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="!loading && !orders.length && !error" class="px-6 py-12 text-center text-sm font-medium text-slate-700">They have not ordered yet.</p>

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
