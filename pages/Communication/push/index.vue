<script setup lang="ts">
// Push Notifications: the messages sent to customers' phones and app inboxes, how each one did, and the way to cancel
// one that is waiting or to take one back that went out.
import { BellRing, ChevronDown, Lightbulb, Plus, RefreshCw, Search, TriangleAlert } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import StatTile from '@/components/custom/insights/StatTile.vue'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/components/ui/toast/use-toast'
import { count, money } from '~/utils/insights'
import type { Push, PushList } from '@/types/push'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Push Notifications` })

const { getPushes, stopPush } = usePush()
const { businesses, businessId, loadBusinesses } = usePushBusiness()
const { toast } = useToast()

// ---------------------------------------------------------------------------------------------------------- loading

const data = ref<PushList | null>(null)
const loading = ref(false)
const error = ref('')

// Only the newest request may fill the page. A push still going out to the phones is asked about again shortly, so
// "Sending" turns into "Sent" without a click.
let request = 0
let again: ReturnType<typeof setTimeout> | undefined
const load = async () => {
  const mine = ++request
  clearTimeout(again)
  loading.value = true
  try {
    await loadBusinesses()
    const res = await getPushes(businessId.value)
    if (mine !== request) return
    data.value = res
    error.value = ''
    if (res.pushes.some((p) => p.status === 'sending')) again = setTimeout(load, 4000)
  } catch (e) {
    if (mine === request) error.value = pushError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => {
  request++
  clearTimeout(again)
})
const pickBusiness = () => {
  data.value = null
  load()
}

const checkedAt = computed(() => pushWhen(data.value?.checked_at))
const summary = computed(() => data.value?.summary)
const hours = computed(() => data.value?.ordered_within_hours ?? 48)
const within = computed(() => (hours.value % 24 === 0 ? `${hours.value / 24} days` : `${hours.value} hours`))

// The push most opened among those that went to a real group of some size, once there are two to compare.
const best = computed(() => {
  const counted = (data.value?.pushes ?? []).filter((p) => pushCounts(p) && p.customers >= 20 && p.opened > 0)
  return counted.length < 2 ? null : [...counted].sort((a, b) => (b.open_rate ?? 0) - (a.open_rate ?? 0))[0]
})

// ------------------------------------------------------------------------------------------------- tabs and search

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'sent', label: 'Sent' },
  { key: 'stopped', label: 'Stopped' },
] as const
type TabKey = (typeof TABS)[number]['key']
const tab = ref<TabKey>('all')
const search = ref('')

const inTab = (p: Push, key: TabKey) =>
  key === 'all' ||
  (key === 'scheduled' && p.status === 'scheduled') ||
  (key === 'sent' && (p.status === 'sent' || p.status === 'sending')) ||
  (key === 'stopped' && (p.status === 'cancelled' || p.status === 'withdrawn'))
const inTabCount = (key: TabKey) => (data.value?.pushes ?? []).filter((p) => inTab(p, key)).length

const rows = computed(() => {
  const words = search.value.trim().toLowerCase()
  return (data.value?.pushes ?? []).filter(
    (p) => inTab(p, tab.value) && (!words || `${p.title} ${p.body}`.toLowerCase().includes(words)),
  )
})

const openId = ref('')
const wentOut = (p: Push) => p.status === 'sending' || p.status === 'sent' || p.status === 'withdrawn'
const timeLine = (p: Push) => {
  if (p.status === 'scheduled') return `Goes out ${pushWhen(p.send_at)}`
  if (p.status === 'cancelled') return `Was set for ${pushWhen(p.send_at)}`
  return `Sent ${pushWhen(p.sent_at ?? p.send_at)}`
}

// ------------------------------------------------------------------------------------ cancelling and taking back

const stopping = ref<Push | null>(null)
const stopBusy = ref(false)
const stopWords = computed(() => {
  const p = stopping.value
  if (!p) return { title: '', text: '', action: '' }
  if (p.status === 'scheduled') {
    return { title: 'Cancel this push?', text: `"${p.title}" will not go out. A cancelled push cannot be switched back on.`, action: 'Cancel the push' }
  }
  return {
    title: 'Take this push back?',
    text: `"${p.title}" disappears from the app inbox of the ${crmCount(p.customers, 'customer')} who got it. A pop-up already on a phone stays there, and a push taken back cannot be put back.`,
    action: 'Take it back',
  }
})
const stop = async () => {
  const p = stopping.value
  if (!p) return
  stopBusy.value = true
  try {
    const now = await stopPush(businessId.value, p.id)
    toast({ title: now.status === 'cancelled' ? 'The push is cancelled' : 'The push is taken back' })
    stopping.value = null
    await load()
  } catch (e) {
    toast({ title: 'That did not work', description: pushError(e), variant: 'destructive' })
  } finally {
    stopBusy.value = false
  }
}
</script>

<template>
  <div id="push-notifications" class="app-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">Push Notifications</h1>
        <p class="mt-1 text-base text-slate-600">Messages that pop up on customers' phones and stay in their app inbox.</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <template v-if="businesses.length > 1">
          <label for="push-business" class="sr-only">Business</label>
          <select
            id="push-business"
            v-model="businessId"
            class="h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            @change="pickBusiness"
          >
            <option v-for="b in businesses" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </template>
        <span v-if="data" class="text-sm text-slate-500">Checked {{ checkedAt }}</span>
        <button v-if="data" type="button" class="btn-outline" :disabled="loading" @click="load">
          <RefreshCw class="h-4 w-4" :class="loading ? 'animate-spin motion-reduce:animate-none' : ''" aria-hidden="true" />
          Refresh
        </button>
        <NuxtLink to="/communication/push/new" class="btn-primary">
          <Plus class="h-4 w-4" aria-hidden="true" />
          New push
        </NuxtLink>
      </div>
    </div>

    <div v-if="error && !data" class="app-card flex flex-col items-start gap-3 p-5" role="alert">
      <p class="text-base font-semibold text-slate-900">The pushes did not load</p>
      <p class="text-sm text-slate-600">{{ error }}</p>
      <button type="button" class="btn-outline" @click="load">Try again</button>
    </div>

    <div v-else-if="!data" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading the pushes">
      <Skeleton v-for="i in 4" :key="i" class="h-28 rounded-xl" />
      <Skeleton class="h-80 rounded-xl sm:col-span-2 xl:col-span-4" />
    </div>

    <template v-else>
      <p v-if="error" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        This could not be refreshed ({{ error }}). It is as of {{ checkedAt }}.
      </p>
      <p v-if="!data.phones_ready" role="status" class="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>This server cannot reach phones yet: the app's Firebase key is not set on it. A push still lands in the app inbox, but nothing pops up.</span>
      </p>

      <section aria-labelledby="push-figures">
        <h2 id="push-figures" class="sr-only">The last {{ summary?.days }} days</h2>
        <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <li>
            <StatTile
              label="Pushes sent"
              :value="count(summary?.pushes ?? 0)"
              :before="`In the last ${summary?.days} days`"
              help="Pushes that went out to a group. A test to one customer and a cancelled push are not counted."
            />
          </li>
          <li>
            <StatTile
              label="Delivered to customers"
              :value="count(summary?.customers ?? 0)"
              before="Copies put in app inboxes"
              help="Every customer who got a push in their app inbox, added up over the pushes: a customer who got three counts three times."
            />
          </li>
          <li>
            <StatTile
              label="Opened in the app"
              :value="pushRate(summary?.open_rate)"
              :before="`${count(summary?.opened ?? 0)} of ${count(summary?.customers ?? 0)} opened`"
              help="A push counts as opened when the customer opens the message in the app, from the inbox or by tapping the pop-up. Phones on an older version of the app do not report it."
            />
          </li>
          <li>
            <StatTile
              :label="`Ordered within ${within}`"
              :value="count(summary?.ordered ?? 0)"
              :before="`${money(summary?.sales ?? 0)} in those orders`"
              :help="`Customers who paid for an order in the ${within} after a push reached them. A customer, and an order, that followed two pushes counts once. Some would have ordered anyway: it is what followed the push, not proof of what it caused.`"
            />
          </li>
        </ul>
      </section>

      <p v-if="best" class="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
        <Lightbulb class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Most opened: <span class="font-semibold">{{ best.title }}</span>, opened by {{ pushRate(best.open_rate) }} of the
          {{ crmCount(best.customers, 'customer') }} who got it ({{ pushAudience(best).toLowerCase() }}, {{ pushWhen(best.sent_at) }}).
        </span>
      </p>

      <section class="app-card min-w-0 p-4" aria-labelledby="push-list">
        <h2 id="push-list" class="sr-only">The pushes</h2>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="inline-flex flex-wrap gap-1 rounded-lg border border-slate-300 bg-white p-1" role="tablist" aria-label="Which pushes to show">
            <button
              v-for="t in TABS"
              :key="t.key"
              type="button"
              role="tab"
              :aria-selected="tab === t.key"
              aria-controls="push-panel"
              class="min-h-[36px] rounded-md px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
              :class="tab === t.key ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'"
              @click="tab = t.key"
            >
              {{ t.label }}
              <span class="ml-1 font-normal opacity-80">{{ count(inTabCount(t.key)) }}</span>
            </button>
          </div>
          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <label for="push-search" class="sr-only">Find a push</label>
            <input
              id="push-search"
              v-model="search"
              type="search"
              placeholder="Find a push by its words"
              class="h-11 w-64 max-w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            />
          </div>
        </div>

        <div id="push-panel" role="tabpanel" class="mt-3">
          <div v-if="!data.pushes.length" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <span class="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700" aria-hidden="true"><BellRing class="h-6 w-6" /></span>
            <p class="text-base font-semibold text-slate-900">No push has been sent yet</p>
            <p class="max-w-md text-sm text-slate-600">Write a short message, choose who gets it, and send it now or at a set time. Try it on your own phone first.</p>
            <NuxtLink to="/communication/push/new" class="btn-primary">
              <Plus class="h-4 w-4" aria-hidden="true" />
              New push
            </NuxtLink>
          </div>
          <p v-else-if="!rows.length" class="px-4 py-10 text-center text-sm text-slate-600" role="status">No push matches. Try another tab or other words.</p>

          <ul v-else class="divide-y divide-slate-100">
            <li v-for="p in rows" :key="p.id" class="py-3">
              <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
                <img v-if="p.image_url" :src="p.image_url" alt="" loading="lazy" class="h-12 w-12 shrink-0 rounded-lg bg-slate-100 object-cover" />
                <span v-else class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700" aria-hidden="true"><BellRing class="h-5 w-5" /></span>

                <div class="min-w-0 flex-1 basis-64">
                  <p class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold text-slate-900">{{ p.title }}</span>
                    <span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset" :class="PUSH_STATUS[p.status].cls">{{ PUSH_STATUS[p.status].label }}</span>
                  </p>
                  <p class="mt-0.5 line-clamp-2 text-sm text-slate-600">{{ p.body }}</p>
                  <p class="mt-1 text-xs text-slate-500">{{ pushAudience(p) }} · {{ timeLine(p) }}</p>
                </div>

                <dl v-if="wentOut(p)" class="grid shrink-0 grid-cols-3 gap-x-5 text-right tabular-nums">
                  <div>
                    <dt class="text-xs text-slate-500">Got it</dt>
                    <dd class="text-sm font-semibold text-slate-900">{{ count(p.customers) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Opened</dt>
                    <dd class="text-sm font-semibold text-slate-900">{{ pushRate(p.open_rate) }}</dd>
                    <dd class="text-xs text-slate-500">{{ count(p.opened) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Ordered</dt>
                    <dd class="text-sm font-semibold text-slate-900">{{ count(p.ordered) }}</dd>
                    <dd class="text-xs text-slate-500">{{ money(p.sales) }}</dd>
                  </div>
                </dl>

                <div class="flex shrink-0 items-center gap-2">
                  <button v-if="p.status === 'scheduled'" type="button" class="btn-outline" @click="stopping = p">Cancel</button>
                  <button v-else-if="p.status === 'sent' || p.status === 'sending'" type="button" class="btn-outline" @click="stopping = p">Take back</button>
                  <button
                    type="button"
                    class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    :aria-expanded="openId === p.id"
                    :aria-controls="`push-more-${p.id}`"
                    @click="openId = openId === p.id ? '' : p.id"
                  >
                    <ChevronDown class="h-5 w-5 transition-transform duration-200 motion-reduce:transition-none" :class="openId === p.id ? 'rotate-180' : ''" aria-hidden="true" />
                    <span class="sr-only">{{ openId === p.id ? 'Hide' : 'Show' }} the whole message of {{ p.title }}</span>
                  </button>
                </div>
              </div>

              <div v-if="openId === p.id" :id="`push-more-${p.id}`" class="mt-3 grid gap-4 rounded-lg bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_16rem]">
                <div class="min-w-0">
                  <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">What the customer reads</p>
                  <p class="mt-2 text-base font-semibold text-slate-900">{{ p.title }}</p>
                  <p class="mt-1 whitespace-pre-line text-sm text-slate-700">{{ p.body }}</p>
                  <img v-if="p.image_url" :src="p.image_url" alt="The push's picture" loading="lazy" class="mt-3 max-h-56 w-full max-w-md rounded-lg bg-slate-100 object-cover" />
                  <p v-if="p.detail" class="mt-3 whitespace-pre-line break-words text-sm text-slate-700">{{ p.detail }}</p>
                </div>
                <dl class="space-y-2 text-sm">
                  <div>
                    <dt class="text-xs text-slate-500">Goes to</dt>
                    <dd class="text-slate-900">{{ pushAudience(p) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Written</dt>
                    <dd class="text-slate-900">{{ pushWhen(p.created_at) }}</dd>
                  </div>
                  <div v-if="wentOut(p)">
                    <dt class="text-xs text-slate-500">Popped up on</dt>
                    <dd class="text-slate-900">
                      {{ p.status === 'sending' ? 'Going out to the phones now' : crmCount(p.devices, 'phone') }}
                      <span v-if="p.devices_failed" class="block text-xs text-slate-500">
                        {{ crmCount(p.devices_failed, 'phone') }} did not take it: the app was removed or its notifications are off.
                      </span>
                    </dd>
                  </div>
                  <div v-if="wentOut(p)">
                    <dt class="text-xs text-slate-500">Ordered within {{ within }}</dt>
                    <dd class="text-slate-900">{{ crmCount(p.ordered, 'customer') }}, {{ money(p.sales) }}</dd>
                  </div>
                </dl>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </template>

    <AlertDialog :open="!!stopping" @update:open="(open: boolean) => { if (!open && !stopBusy) stopping = null }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ stopWords.title }}</AlertDialogTitle>
          <AlertDialogDescription>{{ stopWords.text }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="stopBusy">Keep it</AlertDialogCancel>
          <!-- A plain button: the dialog's own action button closes it at the click, before the answer is in. -->
          <button type="button" class="btn-danger" :disabled="stopBusy" @click="stop">{{ stopBusy ? 'One moment…' : stopWords.action }}</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
