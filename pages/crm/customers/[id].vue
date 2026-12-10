<script setup lang="ts">
// One customer: whether their email is verified, what they spent, the vouchers they hold and the orders they made.
import { computed, onMounted, ref, watch } from 'vue'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import WalletTable from '@/components/custom/crm/WalletTable.vue'
import CustomerOrders from '@/components/custom/crm/CustomerOrders.vue'
import type { CustomerDetail } from '@/types/crm'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | CRM - Customer` })

const route = useRoute()
const { getCustomer } = useCrm()

const id = computed(() => String(route.params.id ?? ''))
const detail = ref<CustomerDetail | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref('')

// Only the newest request may fill the page: opening another customer while the first is still loading must not
// leave the first one's name on screen.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await getCustomer(id.value)
    if (mine !== request) return
    detail.value = res
    notFound.value = false
    error.value = ''
  } catch (e) {
    if (mine !== request) return
    detail.value = null
    const code = (e as { data?: { code?: string } })?.data?.code
    // An id that is not an id is no customer either.
    notFound.value = code === 'not_found' || code === 'invalid_argument'
    error.value = notFound.value ? '' : crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}
// In the browser only, like the list: the server that renders the page's frame does not ask on the customer's behalf.
onMounted(load)
watch(id, load)

const customer = computed(() => detail.value?.customer ?? null)
const name = computed(() => (customer.value ? crmName(customer.value) : 'Customer'))

const tiles = computed(() => {
  const d = detail.value
  if (!d) return []
  const c = d.customer
  return [
    { label: 'Spend', value: crmMoney(c.spend), note: `${crmCount(c.orders, 'paid order')}` },
    { label: 'Orders', value: c.orders.toLocaleString(), note: 'Paid and not cancelled' },
    { label: 'Average order', value: c.orders ? crmMoney(c.spend / c.orders) : '—', note: c.orders ? 'Spend for each paid order' : 'No paid orders yet' },
    { label: 'Last order', value: crmDate(c.last_order_at) || 'Never', note: crmAgo(c.last_order_at) || 'No paid orders yet' },
    { label: 'Points', value: c.points.toLocaleString(), note: c.tier_name ? `${c.tier_name} tier` : 'No tier yet' },
    { label: 'Unused vouchers', value: d.wallet.unused.toLocaleString(), note: `${d.wallet.used.toLocaleString()} used · ${d.wallet.expired.toLocaleString()} expired` },
  ]
})

const PLATFORMS: Record<string, string> = { android: 'Android', ios: 'iPhone' }

// The card beside the tabs: how to reach them, and where their account stands.
const facts = computed(() => {
  const d = detail.value
  if (!d) return []
  const c = d.customer
  return [
    { label: 'Phone', value: c.phone_number, href: c.phone_number ? `tel:${c.phone_number}` : '' },
    { label: 'Email', value: c.email, href: c.email ? `mailto:${c.email}` : '' },
    { label: 'Email verified', value: c.email_verified ? 'Yes' : 'No', tone: c.email_verified ? 'text-emerald-700' : 'text-amber-700' },
    { label: 'Account', value: c.is_active ? 'Active' : 'Deactivated' },
    { label: 'Date of birth', value: crmBirthday(d.date_of_birth) },
    { label: 'Newsletter', value: d.newsletter ? 'Subscribed' : 'Not subscribed' },
    { label: 'Joined', value: crmDate(c.created_at) },
    { label: 'Last sign-in', value: crmDateTime(d.last_sign_in_at) || 'Never', sub: d.last_sign_in_at ? (d.signed_in ? 'Signed in on a phone now' : 'Not signed in now') : '' },
    ...d.apps.map((app) => ({
      label: `${PLATFORMS[app.platform] ?? crmWords(app.platform)} app`,
      value: `Version ${app.version}${app.patch ? `, patch ${app.patch}` : ''}`,
      sub: app.last_seen_at ? `Last opened ${crmDateTime(app.last_seen_at)}` : '',
    })),
    { label: 'Customer ID', value: c.id, mono: true },
  ] as { label: string; value: string; href?: string; tone?: string; sub?: string; mono?: boolean }[]
})
</script>

<template>
  <div class="min-h-full w-full p-4 pb-16 sm:p-6 lg:p-8">
    <PageHeader :title="name" back="/crm/customers" :subtitle="customer ? `Joined ${crmDate(customer.created_at) || 'on an unknown date'}` : ''">
      <template v-if="customer">
        <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset" :class="crmAccount(customer).cls">{{ crmAccount(customer).label }}</span>
        <span v-if="customer.is_vip" class="inline-flex items-center rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-200">VIP</span>
        <span v-if="customer.tier_name" class="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">{{ customer.tier_name }}</span>
      </template>
    </PageHeader>

    <!-- Not there, or not theirs to see: both read the same -->
    <div v-if="notFound" class="mt-6 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
      <h2 class="text-base font-semibold text-slate-900">Customer not found</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-slate-600">They may have deleted their account, or the link may be wrong.</p>
      <NuxtLink to="/crm/customers" class="mt-4 inline-flex items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Back to customers</NuxtLink>
    </div>

    <div v-else-if="error" role="alert" class="mt-6 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
      <h2 class="text-base font-semibold text-red-800">This customer could not be loaded</h2>
      <p class="mx-auto mt-1 max-w-xl text-sm text-red-700">{{ error }}</p>
      <button type="button" class="mt-4 inline-flex items-center rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50" @click="load">Try again</button>
    </div>

    <template v-else>
      <div class="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" :aria-busy="loading">
        <template v-if="detail">
          <div v-for="tile in tiles" :key="tile.label" class="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p class="text-xs font-medium text-slate-500">{{ tile.label }}</p>
            <p class="mt-1 truncate text-xl font-semibold tabular-nums text-slate-900" :title="tile.value">{{ tile.value }}</p>
            <p class="mt-1 truncate text-xs text-slate-500" :title="tile.note">{{ tile.note }}</p>
          </div>
        </template>
        <template v-else>
          <Skeleton v-for="n in 6" :key="n" class="h-[92px] rounded-2xl" />
        </template>
      </div>

      <div class="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Tabs v-if="detail" default-value="vouchers" class="min-w-0">
          <TabsList>
            <TabsTrigger value="vouchers">Vouchers ({{ detail.wallet.total.toLocaleString() }})</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
          </TabsList>
          <TabsContent value="vouchers"><WalletTable :customer-id="id" /></TabsContent>
          <TabsContent value="orders"><CustomerOrders :customer-id="id" /></TabsContent>
        </Tabs>
        <Skeleton v-else class="h-64 rounded-2xl" />

        <aside v-if="detail" class="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="customer-facts">
          <h2 id="customer-facts" class="text-sm font-semibold text-slate-900">Contact and account</h2>
          <dl class="mt-3 divide-y divide-slate-100 text-sm">
            <div v-for="fact in facts" :key="fact.label" class="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
              <dt class="shrink-0 text-slate-500">{{ fact.label }}</dt>
              <dd class="min-w-0 break-words text-right" :class="[fact.tone ?? 'text-slate-900', fact.tone ? 'font-medium' : '', fact.mono ? 'break-all font-mono text-xs leading-5' : '']">
                <a v-if="fact.href" :href="fact.href" class="underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{{ fact.value }}</a>
                <template v-else>{{ fact.value || '—' }}</template>
                <span v-if="fact.sub" class="mt-0.5 block text-xs font-normal text-slate-500">{{ fact.sub }}</span>
              </dd>
            </div>
          </dl>
        </aside>
        <Skeleton v-else class="h-64 rounded-2xl" />
      </div>
    </template>
  </div>
</template>
