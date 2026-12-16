<script setup lang="ts">
// A new push: the message, who gets it and when, next to how it will look on the phone and in the app. Nothing goes
// out before the last dialog is confirmed.
import { ArrowLeft, BellRing, ChevronLeft, ChevronRight, ImagePlus, Mail, Moon, Send, Trash2, TriangleAlert, Users } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/components/ui/toast/use-toast'
import type { PushAudience, PushAudienceQuery, PushList, PushReach } from '@/types/push'

definePageMeta({ layout: 'default', auth: true })
const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | New push` })

const { getPushes, getPushReach, createPush, uploadPushPicture } = usePush()
const { businesses, businessId, businessName, loadBusinesses } = usePushBusiness()
const { toast } = useToast()

// The server's own limits (push.go); it checks them again.
const MAX_TITLE = 100
const MAX_BODY = 255
const MAX_DETAIL = 4000
const MAX_PICTURE = 2 * 1024 * 1024
const MAX_DAYS_AHEAD = 90

// ----------------------------------------------------------------------------------------- the outlets and the key

const page = ref<PushList | null>(null)
const loadError = ref('')
const load = async () => {
  loadError.value = ''
  try {
    await loadBusinesses()
    page.value = await getPushes(businessId.value)
    askReach()
  } catch (e) {
    loadError.value = pushError(e)
  }
}
onMounted(load)

// ------------------------------------------------------------------------------------------------------- the draft

const draft = reactive({
  title: '',
  body: '',
  detail: '',
  image_url: '',
  audience: 'everyone' as PushAudience,
  outlet_id: '',
  customer: '',
})
const when = ref<'now' | 'later'>('now')
const day = ref('')
const time = ref('')

const pickBusiness = () => {
  // Outlets and pictures belong to a business.
  draft.outlet_id = ''
  draft.image_url = ''
  page.value = null
  load()
}

const today = pushDay(new Date())
const lastDay = pushDay(new Date(Date.now() + MAX_DAYS_AHEAD * 86_400_000))
watch(when, (now) => {
  if (now !== 'later' || day.value) return
  day.value = pushDay(new Date(Date.now() + 86_400_000))
  time.value = '11:00'
})
const sendAt = computed(() => (when.value === 'later' && day.value && time.value ? pushMoment(day.value, time.value) : null))
const isNight = computed(() => (when.value === 'now' ? pushIsNight(new Date()) : !!sendAt.value && pushIsNight(sendAt.value)))

// ------------------------------------------------------------------------------------------------------ the picture

const uploading = ref(false)
const pictureError = ref('')
const pickPicture = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // so the same file can be picked again
  if (!file) return
  pictureError.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    pictureError.value = 'The picture must be a JPG, PNG or WebP file.'
    return
  }
  if (file.size > MAX_PICTURE) {
    pictureError.value = 'The picture is over 2 MB. Make it smaller and add it again.'
    return
  }
  uploading.value = true
  try {
    draft.image_url = await uploadPushPicture(businessId.value, file)
  } catch (e) {
    pictureError.value = pushError(e)
  } finally {
    uploading.value = false
  }
}

// ------------------------------------------------------------------------------------------------- who would get it

const audienceQuery = (): PushAudienceQuery => ({
  business_id: businessId.value || undefined,
  audience: draft.audience,
  outlet_id: draft.audience === 'outlet' ? draft.outlet_id || undefined : undefined,
  customer: draft.audience === 'one' ? draft.customer.trim() : undefined,
})

const reach = ref<PushReach | null>(null)
const reachError = ref('')
const counting = ref(false)
let reachRequest = 0
let reachTimer: ReturnType<typeof setTimeout> | undefined
// Counts again a moment after the group changes; only the newest answer is kept.
function askReach() {
  clearTimeout(reachTimer)
  const mine = ++reachRequest
  reach.value = null
  reachError.value = ''
  const query = audienceQuery()
  const unfinished = (query.audience === 'outlet' && !query.outlet_id) || (query.audience === 'one' && (query.customer ?? '').length < 6)
  counting.value = !!page.value && !unfinished
  if (!counting.value) return
  reachTimer = setTimeout(async () => {
    try {
      const answer = await getPushReach(query)
      if (mine === reachRequest) reach.value = answer
    } catch (e) {
      if (mine === reachRequest) reachError.value = pushError(e)
    } finally {
      if (mine === reachRequest) counting.value = false
    }
  }, query.audience === 'one' ? 600 : 150)
}
watch(() => [draft.audience, draft.outlet_id, draft.customer], askReach)
onBeforeUnmount(() => {
  reachRequest++
  clearTimeout(reachTimer)
})

const isTest = computed(() => draft.audience === 'one')
const outletName = computed(() => page.value?.outlets.find((o) => o.id === draft.outlet_id)?.name ?? '')
const groupName = computed(() => pushAudience({ audience: draft.audience, outlet_name: outletName.value, customer_name: reach.value?.customer_name ?? '' }))

// ---------------------------------------------------------------------------------------------------------- sending

// What still stops the push from going out, one thing at a time.
const problem = computed(() => {
  if (!draft.title.trim()) return 'Write a title.'
  if (!draft.body.trim()) return 'Write a message.'
  if (uploading.value) return 'The picture is still uploading.'
  if (draft.audience === 'outlet' && !draft.outlet_id) return 'Choose the outlet.'
  if (reachError.value) return reachError.value
  if (isTest.value && !reach.value && !counting.value) return "Enter the customer's phone number or email."
  if (when.value === 'later') {
    if (!sendAt.value || Number.isNaN(sendAt.value.getTime())) return 'Choose the day and the time.'
    if (sendAt.value.getTime() <= Date.now()) return 'That time has passed. Choose a later one.'
    if (sendAt.value.getTime() > Date.now() + MAX_DAYS_AHEAD * 86_400_000) return `A push can be scheduled up to ${MAX_DAYS_AHEAD} days ahead.`
  }
  if (when.value === 'now' && reach.value && reach.value.customers === 0) {
    if (isTest.value) return `${reach.value.customer_name || 'This customer'} turned news and offers off, so nothing would reach them.`
    return reach.value.left_out ? 'Everyone in this group turned news and offers off.' : 'Nobody is in this group right now.'
  }
  return ''
})
const ready = computed(() => !problem.value && !counting.value && !!page.value)

const confirmOpen = ref(false)
const sending = ref(false)
const confirmWords = computed(() => {
  const title = draft.title.trim()
  const people = reach.value ? crmCount(reach.value.customers, 'customer') : 'the group'
  if (when.value === 'later' && sendAt.value) {
    return {
      title: 'Schedule this push?',
      text: `"${title}" goes out on ${pushWhen(sendAt.value)}, Malaysia time, to whoever is in the group then (${people} today). It can be cancelled until it goes out.`,
      action: 'Schedule it',
    }
  }
  return {
    title: isTest.value ? 'Send this test?' : 'Send this push now?',
    text: isTest.value
      ? `"${title}" goes to ${reach.value?.customer_name || 'the customer'} now.`
      : `"${title}" goes to ${people} now. Its words cannot be changed once it is out; it can only be taken back out of the app inbox.`,
    action: 'Send it now',
  }
})

const send = async () => {
  if (sending.value) return
  sending.value = true
  try {
    const sent = await createPush({
      ...audienceQuery(),
      title: draft.title.trim(),
      body: draft.body.trim(),
      detail: draft.detail.trim(),
      image_url: draft.image_url,
      send_at: sendAt.value?.toISOString(),
    })
    confirmOpen.value = false
    if (sent.status === 'scheduled') {
      toast({ title: `Scheduled for ${pushWhen(sent.send_at)}` })
    } else if (isTest.value) {
      // The words stay, so the real push is one choice away once the test reads well.
      toast({ title: `Sent to ${sent.customer_name || 'the customer'}`, description: 'Look at it on the phone. When it reads well, choose the real group and send it.' })
      return
    } else {
      toast({ title: `Sent to ${crmCount(sent.customers, 'customer')}` })
    }
    await navigateTo('/communication/push')
  } catch (e) {
    toast({ title: 'The push did not go out', description: pushError(e), variant: 'destructive' })
  } finally {
    sending.value = false
  }
}

const card = 'app-card p-4 sm:p-5'
const cardTitle = 'text-base font-semibold text-slate-900'
const label = 'block text-sm font-semibold text-slate-800'
const optional = 'font-normal text-slate-600'
const field = 'block min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 disabled:bg-slate-50 disabled:text-slate-600'
const input = `${field} w-full`
const hint = 'mt-1 text-sm text-slate-600'
const errorText = 'mt-1 text-sm font-semibold text-red-700'
const choice = 'flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors duration-200 focus-within:ring-2 focus-within:ring-emerald-600 motion-reduce:transition-none'
const chosen = (on: boolean) => (on ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white hover:bg-slate-50')
const caption = 'text-xs font-semibold uppercase tracking-wide text-slate-500'
</script>

<template>
  <div id="new-push" class="app-page">
    <div>
      <NuxtLink to="/communication/push" class="inline-flex min-h-[32px] items-center gap-1 text-sm font-semibold text-slate-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        Push Notifications
      </NuxtLink>
      <h1 class="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">New push</h1>
      <p class="mt-1 text-base text-slate-600">It pops up on the phones of the customers you choose and stays in their app inbox.</p>
    </div>

    <div v-if="loadError" class="app-card flex flex-col items-start gap-3 p-5" role="alert">
      <p class="text-base font-semibold text-slate-900">The form did not load</p>
      <p class="text-sm text-slate-600">{{ loadError }}</p>
      <button type="button" class="btn-outline" @click="load">Try again</button>
    </div>

    <div v-else-if="!page" class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]" aria-busy="true" aria-label="Loading the form">
      <Skeleton class="h-96 rounded-xl" />
      <Skeleton class="h-96 rounded-xl" />
    </div>

    <form v-else class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]" novalidate @submit.prevent="ready && (confirmOpen = true)">
      <div class="flex min-w-0 flex-col gap-4">
        <p v-if="!page.phones_ready" role="status" class="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>This server cannot reach phones yet: the app's Firebase key is not set on it. A push still lands in the app inbox, but nothing pops up.</span>
        </p>

        <section v-if="businesses.length > 1" :class="card" aria-labelledby="np-business-title">
          <h2 id="np-business-title" :class="cardTitle">Business</h2>
          <label for="np-business" class="sr-only">The business whose customers get it</label>
          <select id="np-business" v-model="businessId" :class="[input, 'mt-3 max-w-md']" @change="pickBusiness">
            <option v-for="b in businesses" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
          <p :class="hint">Only this business's customers can get the push.</p>
        </section>

        <!-- 1. the message -->
        <section :class="card" aria-labelledby="np-message">
          <h2 id="np-message" :class="cardTitle">1. The message</h2>

          <div class="mt-4">
            <div class="flex items-baseline justify-between gap-3">
              <label for="np-title" :class="label">Title</label>
              <span class="text-xs tabular-nums text-slate-500">{{ draft.title.length }} of {{ MAX_TITLE }}</span>
            </div>
            <input id="np-title" v-model="draft.title" type="text" :maxlength="MAX_TITLE" placeholder="e.g. Free fries this Friday" autocomplete="off" :class="[input, 'mt-1']" aria-describedby="np-title-hint" />
            <p id="np-title-hint" :class="hint">The bold line. A phone shows about the first 40 characters.</p>
          </div>

          <div class="mt-4">
            <div class="flex items-baseline justify-between gap-3">
              <label for="np-body" :class="label">Message</label>
              <span class="text-xs tabular-nums text-slate-500">{{ draft.body.length }} of {{ MAX_BODY }}</span>
            </div>
            <textarea id="np-body" v-model="draft.body" rows="3" :maxlength="MAX_BODY" placeholder="e.g. Order any burger on the app this Friday and the fries are on us." :class="[input, 'mt-1']" aria-describedby="np-body-hint" />
            <p id="np-body-hint" :class="hint">One or two short lines. The pop-up cuts off after about 120 characters; the whole message shows in the app.</p>
          </div>

          <div class="mt-4">
            <p :class="label">Picture <span :class="optional">(optional)</span></p>
            <div class="mt-1 flex flex-wrap items-center gap-3">
              <img v-if="draft.image_url" :src="draft.image_url" alt="The picture that goes with the push" class="h-20 w-40 rounded-lg bg-slate-100 object-cover" />
              <label class="btn-outline cursor-pointer" :class="uploading ? 'pointer-events-none opacity-60' : ''">
                <ImagePlus class="h-4 w-4" aria-hidden="true" />
                {{ uploading ? 'Uploading…' : draft.image_url ? 'Change the picture' : 'Add a picture' }}
                <input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" :disabled="uploading" aria-describedby="np-picture-hint" @change="pickPicture" />
              </label>
              <button v-if="draft.image_url" type="button" class="btn-outline" @click="draft.image_url = ''">
                <Trash2 class="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            </div>
            <p v-if="pictureError" role="alert" :class="errorText">{{ pictureError }}</p>
            <p id="np-picture-hint" :class="hint">JPG, PNG or WebP, up to 2 MB; a wide one fits best. It shows when the message is opened in the app, and in the pop-up on Android phones.</p>
          </div>

          <div class="mt-4">
            <div class="flex items-baseline justify-between gap-3">
              <label for="np-detail" :class="label">More details <span :class="optional">(optional)</span></label>
              <span class="text-xs tabular-nums text-slate-500">{{ draft.detail.length }} of {{ MAX_DETAIL }}</span>
            </div>
            <textarea id="np-detail" v-model="draft.detail" rows="5" :maxlength="MAX_DETAIL" placeholder="e.g. Valid on 18 December at all outlets, for orders made in the app. One per customer." :class="[input, 'mt-1']" aria-describedby="np-detail-hint" />
            <p id="np-detail-hint" :class="hint">Shown under the message once it is opened in the app: the dates, the outlets, the terms.</p>
          </div>
        </section>

        <!-- 2. who gets it -->
        <section :class="card" aria-labelledby="np-who">
          <h2 id="np-who" :class="cardTitle">2. Who gets it</h2>
          <fieldset class="mt-3">
            <legend class="sr-only">The group of customers</legend>
            <div class="grid gap-2 md:grid-cols-2">
              <label v-for="a in PUSH_AUDIENCES" :key="a.key" :class="[choice, chosen(draft.audience === a.key)]">
                <input v-model="draft.audience" type="radio" name="np-audience" :value="a.key" class="mt-1 h-4 w-4 shrink-0 accent-emerald-700 focus:outline-none" />
                <span>
                  <span class="block text-sm font-semibold text-slate-900">{{ a.label }}</span>
                  <span class="block text-sm text-slate-600">{{ a.hint }}</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div v-if="draft.audience === 'outlet'" class="mt-4 max-w-md">
            <label for="np-outlet" :class="label">Outlet</label>
            <select id="np-outlet" v-model="draft.outlet_id" :class="[input, 'mt-1']">
              <option value="" disabled>Choose the outlet</option>
              <option v-for="o in page.outlets" :key="o.id" :value="o.id">{{ o.name }}</option>
            </select>
          </div>
          <div v-if="isTest" class="mt-4 max-w-md">
            <label for="np-customer" :class="label">The customer's phone number or email</label>
            <input id="np-customer" v-model="draft.customer" type="text" inputmode="email" autocomplete="off" placeholder="e.g. 012 345 6789" :class="[input, 'mt-1']" aria-describedby="np-customer-hint" />
            <p id="np-customer-hint" :class="hint">The one they signed up to the app with. Use your own to try the push first.</p>
          </div>

          <div class="mt-4 flex items-start gap-3 rounded-lg bg-slate-50 p-3" role="status" aria-live="polite">
            <Users class="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
            <p v-if="counting" class="text-sm text-slate-600">Counting…</p>
            <p v-else-if="reachError" class="text-sm font-semibold text-red-700">{{ reachError }}</p>
            <p v-else-if="!reach" class="text-sm text-slate-600">{{ isTest ? "Enter the customer's phone number or email to find them." : 'Choose the outlet to see how many customers that is.' }}</p>
            <div v-else-if="isTest" class="text-sm text-slate-700">
              <p class="font-semibold text-slate-900">Goes to {{ reach.customer_name || 'this customer' }}</p>
              <p v-if="!reach.customers">They turned news and offers off, so nothing would reach them.</p>
              <p v-else-if="!reach.phones">They are not signed in on a phone, so it shows in their app inbox only.</p>
              <p v-else>It pops up on their phone and shows in their app inbox.</p>
            </div>
            <div v-else class="text-sm text-slate-700">
              <p class="font-semibold text-slate-900">{{ crmCount(reach.customers, 'customer') }} would get it today</p>
              <p v-if="reach.customers">{{ reach.phones.toLocaleString() }} of them {{ reach.phones === 1 ? 'is' : 'are' }} signed in on a phone, where it also pops up. The rest see it in their app inbox.</p>
              <p v-if="reach.left_out">{{ reach.left_out.toLocaleString() }} more {{ reach.left_out === 1 ? 'is' : 'are' }} in this group but turned news and offers off, so {{ reach.left_out === 1 ? 'that one is' : 'they are' }} left out.</p>
            </div>
          </div>
        </section>

        <!-- 3. when -->
        <section :class="card" aria-labelledby="np-when">
          <h2 id="np-when" :class="cardTitle">3. When</h2>
          <fieldset class="mt-3">
            <legend class="sr-only">When it goes out</legend>
            <div class="grid gap-2 md:grid-cols-2">
              <label :class="[choice, chosen(when === 'now')]">
                <input v-model="when" type="radio" name="np-when" value="now" class="mt-1 h-4 w-4 shrink-0 accent-emerald-700 focus:outline-none" />
                <span>
                  <span class="block text-sm font-semibold text-slate-900">Now</span>
                  <span class="block text-sm text-slate-600">It goes out as soon as you confirm.</span>
                </span>
              </label>
              <label :class="[choice, chosen(when === 'later')]">
                <input v-model="when" type="radio" name="np-when" value="later" class="mt-1 h-4 w-4 shrink-0 accent-emerald-700 focus:outline-none" />
                <span>
                  <span class="block text-sm font-semibold text-slate-900">At a set time</span>
                  <span class="block text-sm text-slate-600">It goes out by itself, within a minute of that time.</span>
                </span>
              </label>
            </div>
          </fieldset>
          <div v-if="when === 'later'" class="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label for="np-day" :class="label">Day</label>
              <input id="np-day" v-model="day" type="date" :min="today" :max="lastDay" :class="[field, 'mt-1']" />
            </div>
            <div>
              <label for="np-time" :class="label">Time</label>
              <input id="np-time" v-model="time" type="time" :class="[field, 'mt-1']" />
            </div>
            <p class="pb-2 text-sm text-slate-600">Malaysia time{{ sendAt && !Number.isNaN(sendAt.getTime()) ? `: ${pushWhen(sendAt)}` : '' }}</p>
          </div>
          <p v-if="isNight" role="status" class="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <Moon class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>That is between 10 at night and 8 in the morning in Malaysia. Phones would sound while customers sleep, and a push at that hour gets notifications switched off.</span>
          </p>
        </section>
      </div>

      <!-- how it will look, and the button -->
      <aside class="flex min-w-0 flex-col gap-4 xl:sticky xl:top-4" aria-labelledby="np-look">
        <section :class="card">
          <h2 id="np-look" :class="cardTitle">How it will look</h2>

          <p :class="[caption, 'mt-4']">On the phone</p>
          <div class="mt-2 rounded-2xl bg-slate-800 p-3">
            <div class="flex items-start gap-3 rounded-xl bg-white p-3 shadow">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00A859] text-white" aria-hidden="true"><BellRing class="h-5 w-5" /></span>
              <div class="min-w-0 flex-1">
                <p class="flex items-center justify-between gap-2 text-xs text-slate-500"><span>SANTÉ</span><span>now</span></p>
                <p class="truncate text-sm font-semibold text-slate-900">{{ draft.title.trim() || 'Your title' }}</p>
                <p class="line-clamp-2 break-words text-sm text-slate-700">{{ draft.body.trim() || 'Your message' }}</p>
              </div>
              <img v-if="draft.image_url" :src="draft.image_url" alt="" class="h-10 w-10 shrink-0 rounded-md bg-slate-100 object-cover" />
            </div>
          </div>

          <p :class="[caption, 'mt-5']">In the app's inbox</p>
          <div class="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <span class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700" aria-hidden="true">
              <Mail class="h-5 w-5" />
              <span class="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-bold text-slate-900">{{ draft.title.trim() || 'Your title' }}</p>
              <p class="line-clamp-2 break-words text-sm text-slate-600">{{ draft.body.trim() || 'Your message' }}</p>
              <p class="mt-1 text-xs text-slate-500">{{ pushWhen(sendAt && !Number.isNaN(sendAt.getTime()) ? sendAt : new Date()) }}</p>
            </div>
            <ChevronRight class="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          </div>

          <p :class="[caption, 'mt-5']">Opened in the app</p>
          <div class="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <p class="flex items-center gap-1 border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">
              <ChevronLeft class="h-4 w-4 text-slate-500" aria-hidden="true" />
              Notification
            </p>
            <div class="max-h-96 overflow-y-auto p-3">
              <p class="break-words text-base font-bold text-slate-900">{{ draft.title.trim() || 'Your title' }}</p>
              <p class="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{{ draft.body.trim() || 'Your message' }}</p>
              <img v-if="draft.image_url" :src="draft.image_url" alt="" class="mt-3 w-full rounded-lg bg-slate-100 object-cover" />
              <p v-if="draft.detail.trim()" class="mt-3 whitespace-pre-line break-words text-sm text-slate-700">{{ draft.detail.trim() }}</p>
            </div>
          </div>
        </section>

        <section :class="card" aria-labelledby="np-send">
          <h2 id="np-send" :class="cardTitle">Send it</h2>
          <dl class="mt-3 space-y-2 text-sm">
            <div v-if="businesses.length > 1" class="flex justify-between gap-3">
              <dt class="text-slate-600">Business</dt>
              <dd class="text-right font-medium text-slate-900">{{ businessName }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-slate-600">Goes to</dt>
              <dd class="text-right font-medium text-slate-900">
                {{ groupName }}
                <span v-if="reach && !isTest" class="block font-normal text-slate-600">{{ crmCount(reach.customers, 'customer') }} today</span>
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-slate-600">When</dt>
              <dd class="text-right font-medium text-slate-900">{{ when === 'now' ? 'Now' : sendAt && !Number.isNaN(sendAt.getTime()) ? pushWhen(sendAt) : 'Not set yet' }}</dd>
            </div>
          </dl>
          <button type="submit" class="btn-primary mt-4 w-full" :disabled="!ready">
            <Send class="h-4 w-4" aria-hidden="true" />
            {{ when === 'later' ? 'Schedule the push' : isTest ? 'Send the test' : 'Send the push' }}
          </button>
          <p v-if="problem" class="mt-2 text-sm text-slate-600" role="status">{{ problem }}</p>
          <p v-else class="mt-2 text-sm text-slate-600">You are asked once more before anything goes out.</p>
        </section>
      </aside>
    </form>

    <AlertDialog :open="confirmOpen" @update:open="(open: boolean) => { if (!sending) confirmOpen = open }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmWords.title }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmWords.text }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="sending">Not yet</AlertDialogCancel>
          <!-- A plain button: the dialog's own action button closes it at the click, before the push is saved. -->
          <button type="button" class="btn-primary" :disabled="sending" @click="send">{{ sending ? 'Sending…' : confirmWords.action }}</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
