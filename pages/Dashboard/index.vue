<script setup lang="ts">
import { ChevronRight, Copy, LoaderCircle, Ticket } from 'lucide-vue-next'
import { buildSidebarSections } from '~/utils/sidebarMenu'
import { menuIcons } from '~/utils/menuIcons'
import { useToast } from '~/components/ui/toast/use-toast'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Home` })

// The layout has loaded who is signed in before any page is drawn.
const profileStore = useMyProfileStore()
const { generateVipCode, getUsersWithOutletGroupRole } = useUsers()
const { getFullReportSummaryDetails } = useFinances()
const { toast } = useToast()

const businessId = computed(() => (profileStore.myProfile?.business_id as string) || '')
const firstName = computed(() => profileStore.myProfile?.first_name?.trim() || '')

// Every page this person may open, as big buttons: the same names, pictures and groups as the left menu.
const groups = computed(() =>
  buildSidebarSections((permission) => {
    try {
      return profileStore.checkPermission(permission)
    } catch {
      return false
    }
  })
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

// The last 30 days. A number that could not be loaded shows a dash, not a 0 that looks like no sales.
const sales = ref<number | null>(null)
const orders = ref<number | null>(null)
const staff = ref<number | null>(null)
const money = (value: number | null) => (value === null ? '-' : `RM ${value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const count = (value: number | null) => (value === null ? '-' : value.toLocaleString('en-MY'))

onMounted(async () => {
  if (!businessId.value) return
  const start = new Date()
  start.setDate(start.getDate() - 30)
  const [summary, people] = await Promise.allSettled([
    getFullReportSummaryDetails('', start.toISOString(), new Date().toISOString()),
    getUsersWithOutletGroupRole(businessId.value),
  ])
  if (summary.status === 'fulfilled') {
    sales.value = summary.value?.sales_info?.total_net_sales ?? 0
    orders.value = summary.value?.sales_info?.no_of_sales_trans ?? 0
  }
  if (people.status === 'fulfilled') staff.value = people.value?.length ?? 0
})

// VIP code: one code for one customer.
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
  <div class="app-page">
    <div>
      <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">{{ firstName ? `Hello, ${firstName}` : 'Hello' }}</h1>
      <p class="mt-1 text-base text-slate-600">What do you want to do?</p>
    </div>

    <!-- The last 30 days in three numbers -->
    <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div class="app-card p-4">
        <dt class="text-sm font-medium text-slate-600">Sales, last 30 days</dt>
        <dd class="mt-1 text-2xl font-bold tabular-nums text-slate-900">{{ money(sales) }}</dd>
      </div>
      <div class="app-card p-4">
        <dt class="text-sm font-medium text-slate-600">Orders, last 30 days</dt>
        <dd class="mt-1 text-2xl font-bold tabular-nums text-slate-900">{{ count(orders) }}</dd>
      </div>
      <div class="app-card p-4">
        <dt class="text-sm font-medium text-slate-600">Staff accounts</dt>
        <dd class="mt-1 text-2xl font-bold tabular-nums text-slate-900">{{ count(staff) }}</dd>
      </div>
    </dl>

    <!-- Every page, as a big button -->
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

    <section class="app-card mt-2 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5" aria-labelledby="vip-title">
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
