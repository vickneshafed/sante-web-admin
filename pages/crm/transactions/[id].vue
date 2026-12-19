<script setup lang="ts">
// One app order's payment, for when a customer says they paid and the order says otherwise: every payment started for
// it, every answer the bank or the card gateway gave, the references to quote to them, and a check with FPX that
// changes nothing unless someone confirms.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RefreshCw, TriangleAlert } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast/use-toast'
import type { OrderState, PaymentAnswer, PaymentCheck, PaymentStory } from '@/types/crm'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | CRM - Payment` })

const route = useRoute()
const { getPayment, checkPayment, markPaid } = useCrm()
const { toast } = useToast()

const id = computed(() => String(route.params.id ?? ''))
const story = ref<PaymentStory | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref('')

// Only the newest request may fill the page.
let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const res = await getPayment(id.value)
    if (mine !== request) return
    story.value = res
    notFound.value = false
    error.value = ''
  } catch (e) {
    if (mine !== request) return
    story.value = null
    const code = (e as { data?: { code?: string } })?.data?.code
    notFound.value = code === 'not_found' || code === 'invalid_argument'
    error.value = notFound.value ? '' : crmError(e)
  } finally {
    if (mine === request) loading.value = false
  }
}
onMounted(load)
watch(id, load)
onBeforeUnmount(() => request++)

const order = computed(() => story.value?.order ?? null)
const PROVIDER: Record<string, string> = { fpx: 'FPX', cybersource: 'CyberSource' }
const providerName = computed(() => PROVIDER[order.value?.provider ?? ''] ?? 'the bank')
const STATE: Record<OrderState, string> = { paid: 'Paid', unpaid: 'Not paid', failed: 'Payment failed', refunded: 'Refunded', cancelled: 'Cancelled' }

// The newest answer that names the provider's own transaction: the reference to quote to the bank.
const latest = computed(() => [...(story.value?.answers ?? [])].reverse().find((a) => a.reference) ?? null)
const started = computed(() => story.value?.attempts.at(-1) ?? null)

const facts = computed(() => {
  const o = order.value
  if (!o) return []
  return [
    { label: 'Paid with', value: [crmPayment(o.payment_method), o.banking && `${crmWords(o.banking)} banking`].filter(Boolean).join(', ') },
    { label: 'Bank', value: o.bank },
    { label: 'Amount', value: crmMoney(o.total) },
    { label: 'Order', value: crmWords(o.order_status) },
    { label: 'Payment', value: crmWords(o.payment_status) },
    { label: 'Ordered', value: crmDateTime(o.order_date) },
    { label: 'Last changed', value: crmDateTime(o.updated_at) },
  ].filter((f) => f.value)
})

// What to quote to the bank, the card gateway or the outlet.
const codes = computed(() => {
  const o = order.value
  if (!o) return []
  const fields = latest.value?.fields ?? {}
  return [
    { label: 'Order no.', value: o.order_number },
    { label: 'Receipt no.', value: o.receipt_number },
    { label: `Reference ${providerName.value} was given`, value: started.value?.gateway_reference !== o.order_number ? (started.value?.gateway_reference ?? '') : '' },
    { label: `${providerName.value} transaction ID`, value: latest.value?.reference ?? '' },
    { label: 'Bank approval code', value: fields.fpx_debitAuthNo || fields.auth_code || '' },
    { label: 'Order ID', value: o.id },
  ].filter((c) => c.value)
})

// Who said it, and how it reached SANTE.
const said = (a: PaymentAnswer) => {
  const who = PROVIDER[a.provider] ?? crmWords(a.provider)
  switch (a.source) {
    case 'bank':
      return `${who} told SANTE`
    case 'browser':
      return 'Came back with the customer’s browser'
    case 'check':
      return a.asked_by ? `${a.asked_by} asked ${who}` : `The customer’s app asked ${who}`
    case 'settle':
      return `${a.asked_by || 'Someone'} marked it paid after ${who} confirmed`
  }
  return who
}
const detail = (a: PaymentAnswer) =>
  [
    a.code && (a.meaning ? `Code ${a.code}: ${a.meaning}` : `Code ${a.code}`),
    a.amount != null && crmMoney(a.amount),
    a.bank,
    a.reference && `Transaction ${a.reference}`,
  ]
    .filter(Boolean)
    .join(' · ')

// The check with FPX. Opening it asks at once; it changes nothing until "Yes, mark it paid".
const checkOpen = ref(false)
const checking = ref(false)
const check = ref<PaymentCheck | null>(null)
const checkError = ref('')
const confirming = ref(false)
const marking = ref(false)

const runCheck = async () => {
  checking.value = true
  confirming.value = false
  checkError.value = ''
  try {
    check.value = await checkPayment(id.value)
  } catch (e) {
    check.value = null
    checkError.value = crmError(e)
  } finally {
    checking.value = false
  }
  load() // the question and its answer are now on the payment's record
}
const openCheck = () => {
  checkOpen.value = true
  check.value = null
  runCheck()
}

const verdict = computed(() => {
  const c = check.value
  if (!c) return ''
  const theirs = c.theirs.result
  const why = c.theirs.meaning ? ` (${c.theirs.meaning})` : ''
  if (theirs === 'pending') return `FPX says the payment is still pending${why}.`
  if (c.agree) return theirs === 'paid' ? 'Both say paid.' : `Both say the money was not taken${why}.`
  if (theirs === 'paid') return `FPX says the customer paid, but SANTE has the order ${STATE[c.ours].toLowerCase()}.`
  return `SANTE has the order paid, but FPX says it was not${why}. Ask FPX before you do anything.`
})

const confirmBox = ref<HTMLElement | null>(null)
const markButton = ref<HTMLButtonElement | null>(null)
const askToConfirm = async () => {
  confirming.value = true
  await nextTick()
  confirmBox.value?.focus()
}
const cancelConfirm = async () => {
  confirming.value = false
  await nextTick()
  markButton.value?.focus()
}

const runMarkPaid = async () => {
  marking.value = true
  checkError.value = ''
  try {
    const res = await markPaid(id.value)
    checkOpen.value = false
    toast(
      res.already
        ? { title: 'It was already paid', description: 'Nothing was changed.' }
        : { title: `${order.value?.order_number || 'The order'} is paid`, description: `It went to ${order.value?.outlet_name || 'the outlet'}’s POS.` },
    )
  } catch (e) {
    const code = (e as { data?: { code?: string } })?.data?.code
    checkError.value =
      code === 'permission_denied'
        ? 'Your role may not mark payments paid. Someone who manages Roles & Access can tick “Mark an app payment paid after FPX confirms it” for it.'
        : crmError(e)
    confirming.value = false
  } finally {
    marking.value = false
  }
  load()
}
</script>

<template>
  <div class="min-h-full w-full p-4 pb-16 sm:p-6 lg:p-8">
    <PageHeader
      :title="order?.order_number || 'Payment'"
      back="/crm/transactions"
      :subtitle="order ? [crmDateTime(order.order_date), order.outlet_name].filter(Boolean).join(' · ') : ''"
    >
      <template v-if="story && order">
        <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset" :class="crmOrder(order).cls">{{ crmOrder(order).label }}</span>
        <span v-if="story.attention" class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset" :class="CRM_ATTENTION[story.attention].cls">
          {{ CRM_ATTENTION[story.attention].label }}
        </span>
        <button v-if="story.can_check" type="button" class="btn-primary" @click="openCheck">
          <RefreshCw class="h-4 w-4" aria-hidden="true" />
          Check with FPX
        </button>
      </template>
    </PageHeader>

    <div v-if="notFound" class="mt-6 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
      <h2 class="text-base font-semibold text-slate-900">Order not found</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-slate-600">The link may be wrong, or the order may be another business’s.</p>
      <NuxtLink to="/crm/transactions" class="btn-outline mt-4 inline-flex">Back to transactions</NuxtLink>
    </div>

    <div v-else-if="error" role="alert" class="mt-6 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
      <h2 class="text-base font-semibold text-red-800">This payment could not be loaded</h2>
      <p class="mx-auto mt-1 max-w-xl text-sm text-red-700">{{ error }}</p>
      <button type="button" class="mt-4 inline-flex items-center rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50" @click="load">Try again</button>
    </div>

    <template v-else-if="story && order">
      <!-- What is wrong, and what to do about it -->
      <div v-if="story.attention" class="mt-5 flex gap-3 rounded-2xl border px-4 py-3 text-sm" :class="story.attention === 'paid_not_recorded' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'">
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p>{{ CRM_ATTENTION[story.attention].why }}</p>
          <p v-if="story.can_check" class="mt-1">Check with FPX to see where it stands.</p>
          <p v-else-if="order.provider === 'cybersource'" class="mt-1">
            Look it up in the CyberSource Business Center by the reference {{ started?.gateway_reference || order.order_number }}: SANTE has no key to ask CyberSource from here.
          </p>
        </div>
      </div>

      <div class="mt-5 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div class="min-w-0 space-y-4">
          <!-- Every answer, oldest first -->
          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="answers">
            <h2 id="answers" class="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">What {{ providerName }} said</h2>
            <ol v-if="story.answers.length" class="divide-y divide-slate-100">
              <li v-for="(a, i) in story.answers" :key="i" class="px-4 py-3">
                <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div class="min-w-0">
                    <p class="font-medium text-slate-900">{{ said(a) }}</p>
                    <p class="text-xs text-slate-500">{{ crmDateTime(a.at) }}</p>
                  </div>
                  <span class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="CRM_ANSWER[a.result].cls">{{ CRM_ANSWER[a.result].label }}</span>
                </div>
                <p v-if="detail(a)" class="mt-1 break-words text-sm text-slate-700">{{ detail(a) }}</p>
                <details v-if="Object.keys(a.fields).length" class="text-sm">
                  <summary class="-mb-2 inline-flex min-h-[44px] cursor-pointer items-center rounded text-xs font-medium text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                    Everything it said ({{ Object.keys(a.fields).length }})
                  </summary>
                  <dl class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs">
                    <template v-for="key in Object.keys(a.fields).sort()" :key="key">
                      <dt class="text-slate-500">{{ key }}</dt>
                      <dd class="break-all text-slate-800">{{ a.fields[key] || '—' }}</dd>
                    </template>
                  </dl>
                </details>
              </li>
            </ol>
            <p v-else class="px-4 py-6 text-sm text-slate-600">
              No answer about this payment has reached SANTE.
              <template v-if="story.can_check">Check with FPX to ask.</template>
            </p>
            <p v-if="order.provider === 'cybersource'" class="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
              Card payments can’t be checked from here: SANTE has no key to ask CyberSource. Its Business Center has every card payment.
            </p>
          </section>

          <!-- What was started at the provider -->
          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="attempts">
            <h2 id="attempts" class="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Payments started</h2>
            <ol v-if="story.attempts.length" class="divide-y divide-slate-100">
              <li v-for="t in story.attempts" :key="t.id" class="px-4 py-3">
                <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div class="min-w-0">
                    <p class="font-medium text-slate-900">{{ crmPayment(t.method) }} · <span class="tabular-nums">{{ crmMoney(t.amount) }}</span></p>
                    <p class="text-xs text-slate-500">{{ crmDateTime(t.at) }}</p>
                  </div>
                  <span class="text-sm text-slate-700">{{ crmWords(t.status) }}</span>
                </div>
                <p v-if="t.gateway_reference" class="mt-1 text-sm text-slate-600">
                  Reference <span class="select-all break-all font-mono text-xs text-slate-900">{{ t.gateway_reference }}</span>
                </p>
                <p v-if="t.error" class="mt-1 break-all font-mono text-xs text-slate-600">{{ t.error }}</p>
              </li>
            </ol>
            <p v-else class="px-4 py-6 text-sm text-slate-600">No payment was started at a bank or card gateway for this order.</p>
          </section>
        </div>

        <aside class="min-w-0 space-y-4">
          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="payment-facts">
            <h2 id="payment-facts" class="text-sm font-semibold text-slate-900">Payment</h2>
            <dl class="mt-3 divide-y divide-slate-100 text-sm">
              <div v-for="f in facts" :key="f.label" class="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <dt class="shrink-0 text-slate-500">{{ f.label }}</dt>
                <dd class="min-w-0 break-words text-right text-slate-900">{{ f.value }}</dd>
              </div>
            </dl>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="payment-codes">
            <h2 id="payment-codes" class="text-sm font-semibold text-slate-900">References and codes</h2>
            <dl class="mt-3 divide-y divide-slate-100 text-sm">
              <div v-for="c in codes" :key="c.label" class="py-2 first:pt-0 last:pb-0">
                <dt class="text-slate-500">{{ c.label }}</dt>
                <dd class="select-all break-all font-mono text-xs leading-5 text-slate-900">{{ c.value }}</dd>
              </div>
            </dl>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="payment-customer">
            <h2 id="payment-customer" class="text-sm font-semibold text-slate-900">Customer</h2>
            <p class="mt-2 text-sm">
              <span v-if="order.customer_deleted || !order.customer_id" class="text-slate-500">Deleted account</span>
              <NuxtLink v-else :to="`/crm/customers/${order.customer_id}`" class="font-medium text-slate-900 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                {{ order.customer_name || 'No name' }}
              </NuxtLink>
            </p>
          </section>
        </aside>
      </div>
    </template>

    <div v-else-if="loading" class="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]" aria-busy="true">
      <Skeleton class="h-72 rounded-2xl" />
      <Skeleton class="h-72 rounded-2xl" />
    </div>

    <Dialog :open="checkOpen" @update:open="checkOpen = $event">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Check payment with FPX</DialogTitle>
          <DialogDescription>Asks FPX for this payment’s status. Nothing changes unless you confirm.</DialogDescription>
        </DialogHeader>

        <p class="sr-only" role="status">{{ checking ? 'Asking FPX…' : verdict }}</p>
        <div class="space-y-3 text-sm">
          <p v-if="checking" class="flex items-center gap-2 text-slate-600">
            <RefreshCw class="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            Asking FPX…
          </p>
          <p v-if="checkError" role="alert" class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">{{ checkError }}</p>

          <template v-if="check && !checking">
            <div class="grid grid-cols-2 divide-x divide-slate-200 rounded-xl border border-slate-200">
              <div class="px-3 py-2.5">
                <p class="text-xs text-slate-500">In SANTE</p>
                <p class="mt-0.5 font-semibold text-slate-900">{{ STATE[check.ours] }}</p>
              </div>
              <div class="px-3 py-2.5">
                <p class="text-xs text-slate-500">At FPX</p>
                <p class="mt-0.5 font-semibold" :class="check.theirs.result === 'paid' ? 'text-emerald-700' : check.theirs.result === 'pending' ? 'text-amber-800' : 'text-red-700'">
                  {{ CRM_ANSWER[check.theirs.result].label }}
                </p>
              </div>
            </div>
            <p class="text-slate-800">{{ verdict }}</p>
            <dl class="divide-y divide-slate-100 rounded-xl bg-slate-50 px-3 py-1">
              <div v-for="row in [
                { label: 'Looked up by', value: check.looked_up_by },
                { label: 'FPX code', value: [check.theirs.code, check.theirs.meaning].filter(Boolean).join(': ') },
                { label: 'Amount', value: check.theirs.amount != null ? crmMoney(check.theirs.amount) : '' },
                { label: 'FPX transaction ID', value: check.theirs.reference },
                { label: 'Bank', value: check.theirs.bank },
              ].filter((r) => r.value)" :key="row.label" class="flex flex-col gap-0.5 py-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <dt class="shrink-0 text-slate-500">{{ row.label }}</dt>
                <dd class="min-w-0 break-all text-slate-900 sm:text-right">{{ row.value }}</dd>
              </div>
            </dl>
            <p v-if="check.blocked" class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">{{ check.blocked }}</p>

            <div v-if="confirming" ref="confirmBox" tabindex="-1" role="group" aria-labelledby="confirm-title" class="rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
              <p id="confirm-title" class="font-semibold text-slate-900">Mark {{ order?.order_number }} paid?</p>
              <ul class="mt-1 list-disc space-y-0.5 pl-5 text-slate-700">
                <li>FPX is asked once more first. Nothing changes unless it still says paid.</li>
                <li>The order goes to {{ order?.outlet_name || 'the outlet' }}’s POS to be made, as Preparing.</li>
                <li>The customer is sent the “Payment Successful” notification and the receipt email, and gets their points.</li>
                <li v-if="check.ours === 'cancelled'">The cancelled order comes back.</li>
              </ul>
            </div>
          </template>
        </div>

        <DialogFooter class="gap-2 sm:gap-0">
          <template v-if="confirming">
            <button type="button" class="btn-outline" :disabled="marking" @click="cancelConfirm">Cancel</button>
            <button type="button" class="btn-primary" :disabled="marking" @click="runMarkPaid">{{ marking ? 'Marking it paid…' : 'Yes, mark it paid' }}</button>
          </template>
          <template v-else>
            <button type="button" class="btn-outline" :disabled="checking" @click="runCheck">Check again</button>
            <button v-if="check?.can_mark_paid && !checking" ref="markButton" type="button" class="btn-primary" @click="askToConfirm">Mark as paid…</button>
          </template>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
