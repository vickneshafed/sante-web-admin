<script setup lang="ts">
// A guide for someone new to this admin: the everyday jobs, step by step, each with the pages it needs. Steps name
// buttons and fields as the pages show them, between ** **, so they print in bold. What someone has ticked off is kept
// in their browser only.
import { computed, onMounted, ref } from 'vue'
import { Check, ChevronRight, Lock } from 'lucide-vue-next'
import { buildSidebarSections, sidebarEntryFor } from '~/utils/sidebarMenu'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | Guide` })

interface Lesson {
  id: string
  title: string
  /** When it is needed, in a line. */
  why: string
  pages: { title: string; path: string }[]
  steps: string[]
  tips: string[]
}

const lessons: Lesson[] = [
  {
    id: 'customers',
    title: 'Look up a customer',
    why: 'When a customer calls or messages: who they are, what they ordered, what they hold.',
    pages: [
      { title: 'Customers', path: '/crm/customers' },
      { title: 'Customer Vouchers', path: '/crm/vouchers' },
      { title: 'Customer Transactions', path: '/crm/transactions' },
    ],
    steps: [
      'Open **People › CRM › Customers**.',
      'Type their name, email or phone number in the search box.',
      'Or narrow the list with the quick lists at the top: **Verified**, **Not verified**, **Joined this month**, **Not bought yet** and **Has vouchers**.',
      'Click the customer’s name. Their page shows what they spent, their orders, their points, their vouchers, and their phone and email.',
      'Looking for a voucher or an order rather than a person? **Customer Vouchers** and **Customer Transactions** each have their own search, by code or by order number.',
    ],
    tips: [
      '**Not verified** means they signed up but never confirmed their email address, so they cannot sign in. This admin cannot confirm it for them or send the email again.',
      'The customer pages only show. Nothing you do there changes a customer.',
      '**Customer Transactions** sorts the app’s orders into **Paid**, **Not paid**, **Payment failed**, **Refunded**, **Cancelled** and **Needs checking**.',
    ],
  },
  {
    id: 'payment',
    title: 'Help a customer who paid but has no order',
    why: 'The most common call: the bank took the money, but the order says not paid or cancelled.',
    pages: [{ title: 'Customer Transactions', path: '/crm/transactions' }],
    steps: [
      'Open **People › CRM › Customer Transactions** and search the order number or the customer.',
      'Click the order number. Its page lists every payment started for the order and everything FPX said about it.',
      'Press **Check with FPX**. It asks FPX where the payment stands, and changes nothing.',
      'If FPX says paid and SANTE does not, press **Mark as paid…**, read what will happen, and confirm. The order goes to the outlet’s POS to be made, and the customer gets the “Payment Successful” notification, the receipt email and their points.',
      'If FPX says it was not paid, the payment did not go through, and the customer can order again.',
    ],
    tips: [
      'Once a day, open the quick list **Needs checking**: app payments of the last 7 days to check with the bank. **Paid at FPX** there means FPX has the money and SANTE does not. Sort those out first.',
      '**Mark as paid…** shows only when FPX says paid and SANTE does not, and only to roles allowed to “Mark an app payment paid after FPX confirms it” (in **Staff › Roles & Access**).',
      'Card payments cannot be checked from here. Look them up in CyberSource’s Business Center.',
      'If the customer’s bank asks for a reference, it is under **References and codes** on the order’s page.',
    ],
  },
  {
    id: 'menu',
    title: 'Add a new dish to the menu',
    why: 'Dishes, prices and categories come from the POS (QubeApps). Here you add what the POS does not have: the picture and the words customers read.',
    pages: [{ title: 'Products', path: '/product/products' }],
    steps: [
      'Add the dish at the POS first, with its price, category and choices. When the POS next sends its menu to SANTE, the dish appears in **Store › Menu & Products › Products**.',
      'It is in the app at once. To keep it out until it is ready, switch **Show in app** off on its row.',
      'Press **Edit** on its row.',
      'Under **Picture**, press **Add picture**: PNG or JPG, up to 4 MB. A square picture on white, about 800 × 800, fits the menu best.',
      'Write the **Description**, a line or two customers read in the app, and the **Calories** if you know them.',
      'Press **Save**. If you switched **Show in app** off, switch it back on.',
    ],
    tips: [
      'Change a dish’s price, category or choices at the POS. A change made here is lost the next time the POS sends its menu.',
      'To take a dish off the app, switch **Show in app** off. Do not delete it: a deleted dish that is still on the POS comes back.',
      '**Off at the POS** on a row means the POS has the dish switched off. **No price yet** means the POS has not sent a price, so the app leaves it out.',
      '**Add product** makes an item the POS does not have. Add dishes at the POS instead, so the POS knows them when an order comes in.',
    ],
  },
  {
    id: 'addons',
    title: 'Add choices and add-ons',
    why: 'Sizes, sides, drinks and extras a customer picks with a dish. Each set of choices is a group, like Size or Add-ons.',
    pages: [
      { title: 'Choices & Add-ons', path: '/product/modifiers' },
      { title: 'Products', path: '/product/products' },
    ],
    steps: [
      'Choices on POS dishes come from the POS too: add them there, and they appear in **Store › Menu & Products › Choices & Add-ons** with their POS code.',
      'To make a group here, press **Add a group** and type the **Modifier Group name**, such as Add-ons. Switch on **Is Multiple Choice** if a customer may pick more than one.',
      'For each choice, fill in the **Option Name** and the **Price Adjustment**: what it adds to the dish’s price, in RM (0 for free). Press **Add Variant** for the next choice, then **Save**.',
      'To put the group on a dish made here (not from the POS), open **Products**, press **Edit** on the dish, then **Add or remove** under **Choices and add-ons**. Tick the group, press **Done**, then **Save**.',
      'To give a choice a picture, press **Edit** on its group, then **Upload Option Image** under the choice, and **Save**.',
    ],
    tips: [
      'Which choices a POS dish offers is set at the POS. A change made here is lost when the POS sends its menu again.',
      'A choice’s **Status** (Active or Inactive) hides it from customers. For a choice from the POS, switch it off at the POS instead: the POS switches it back on.',
      'A dish can show its own picture of a choice: on the dish’s edit page, under **Pictures of these choices on this item**.',
      '**Empty: customers have nothing to pick** on a group means it has no choices yet.',
    ],
  },
  {
    id: 'push',
    title: 'Send a push notification',
    why: 'A message that pops up on customers’ phones and stays in their app inbox.',
    pages: [{ title: 'Push Notifications', path: '/communication/push' }],
    steps: [
      'Open **Mobile App › Push Notifications** and press **New push**.',
      'Under **1. The message**, write a short **Title** (a phone shows about 40 characters) and the **Message** (the pop-up shows about 120). A **Picture** and **More details**, such as dates, outlets and terms, are optional.',
      'Send it to yourself first: under **2. Who gets it**, pick **One customer (a test)** and enter the phone number or email you use in the app. Choose **Now**, press **Send the test** and confirm. Look at it on your phone.',
      'Happy with it? Press **New push** again, write the same message, and pick the real group. The page shows how many customers would get it today.',
      'Under **3. When**, choose **Now**, or **At a set time** in Malaysia time.',
      'Check **How it will look**, press **Send the push** (or **Schedule the push**) and confirm. You are asked once more before anything goes out.',
    ],
    tips: [
      '**Everyone** means every customer who left news and offers on. A customer who turned them off gets nothing.',
      'Do not send between 10 at night and 8 in the morning: phones would sound while customers sleep.',
      'A scheduled push can be cancelled until it goes out. A sent one can be taken back with **Take back**: it leaves the app inboxes, but a pop-up already on a phone stays.',
      'Each push in the list shows how many got it, opened it, and ordered soon after.',
    ],
  },
  {
    id: 'slides',
    title: 'Put a slide or a pop-up in the app',
    why: 'Pictures in the app: slides on the home screen, events on the Promotions page, a pop-up when the app opens, and a slide while an order is tracked.',
    pages: [
      { title: 'Announcements', path: '/communication/announcement' },
      { title: 'Welcome Screens', path: '/communication/onboarding' },
    ],
    steps: [
      'Open **Mobile App › Announcements** and press **Add an announcement**.',
      'Fill in the **Title** and **Description**, then the **Start Date** and **End Date**: it shows only between those dates.',
      'Choose where it shows under **Display Location**: **Home Screen Slide**, **Promotions Page Event**, **App Launch Pop-up** or **Tracking Order Slide**.',
      'Under **Attachment**, upload the picture: wide for home slides and events (2560 × 1080), upright for the pop-up (1080 × 1350).',
      'Set **Status** to **Active** to show it, or **Inactive** to keep it ready but hidden.',
      'Leave **Send a push notification to customers** unticked, and press **Save**.',
    ],
    tips: [
      'Ticking **Send a push notification to customers** sends a push to this business’s customers the moment you save. For a message, use **Push Notifications**: you can test it first and choose who gets it.',
      'An **App Launch Pop-up** shows once on each phone, after the app opens.',
      'To take one down, set it to **Inactive** or delete it. After its end date it shows **Expired**.',
      'The **Overlay image** is a small PNG with a see-through background, shown over the top-left corner of a slide. Leave it empty for none.',
      '**Welcome Screens** are the screens a new customer swipes through when they first open the app. Press **Add a welcome screen**, give it a **Title** and a picture, and use **Change the order** to put them in order.',
    ],
  },
]

const profileStore = useMyProfileStore()
const can = (permission: string) => {
  try {
    return profileStore.checkPermission(permission)
  } catch {
    return false
  }
}
// A page this person may not open is named, not linked: the menu leaves it out for them too.
const sections = computed(() => buildSidebarSections(can))
const opens = (path: string) => !!sidebarEntryFor(path, sections.value)

const KEY = 'sante-guide-done'
const done = ref<string[]>([])
onMounted(() => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || '[]')
    done.value = Array.isArray(kept) ? kept : []
  } catch {
    done.value = []
  }
})
const isDone = (id: string) => done.value.includes(id)
const setDone = (id: string, value: boolean) => {
  done.value = value ? [...new Set([...done.value, id])] : done.value.filter((d) => d !== id)
  localStorage.setItem(KEY, JSON.stringify(done.value))
}
const doneCount = computed(() => lessons.filter((l) => isDone(l.id)).length)
// The first job not done yet starts open.
const next = computed(() => lessons.find((l) => !isDone(l.id))?.id)

const parts = (text: string) => text.split('**')
</script>

<template>
  <div class="app-page pb-16">
    <PageHeader />

    <section class="app-card p-4 sm:p-5" aria-labelledby="guide-start">
      <h2 id="guide-start" class="text-base font-semibold text-slate-900">Before you start</h2>
      <ul class="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700">
        <li>This admin is live: what you save here reaches the customers’ app.</li>
        <li>
          The menu shows only the pages your role may open. If one you need is missing, ask an admin to add
          it to your role in <strong class="font-semibold text-slate-900">Staff › Roles &amp; Access</strong>.
        </li>
        <li>Take the jobs below in any order, and tick <strong class="font-semibold text-slate-900">I have done this</strong> once you have tried one.</li>
      </ul>
      <div class="mt-4 max-w-md">
        <p class="text-sm font-medium text-slate-700">{{ doneCount }} of {{ lessons.length }} done</p>
        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div
            class="h-full rounded-full bg-emerald-600 transition-[width] duration-300 motion-reduce:transition-none"
            :style="{ width: `${(doneCount / lessons.length) * 100}%` }"
          />
        </div>
      </div>
    </section>

    <ol class="flex flex-col gap-3" aria-label="Jobs">
      <li v-for="(lesson, n) in lessons" :key="lesson.id">
        <details class="app-card group" :open="lesson.id === next">
          <summary
            class="flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:px-5 [&::-webkit-details-marker]:hidden"
          >
            <span
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
              :class="isDone(lesson.id) ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'"
              aria-hidden="true"
            >
              <Check v-if="isDone(lesson.id)" class="h-4 w-4" />
              <template v-else>{{ n + 1 }}</template>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-base font-semibold text-slate-900">
                {{ lesson.title }}<span v-if="isDone(lesson.id)" class="sr-only"> (done)</span>
              </span>
              <span class="block text-sm text-slate-600">{{ lesson.why }}</span>
            </span>
            <ChevronRight class="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
          </summary>

          <div class="border-t border-slate-100 px-4 pb-5 pt-4 sm:px-5">
            <div class="flex flex-wrap gap-2">
              <template v-for="page in lesson.pages" :key="page.path">
                <NuxtLink v-if="opens(page.path)" :to="page.path" class="btn-outline">
                  Open {{ page.title }}
                  <ChevronRight class="h-4 w-4" aria-hidden="true" />
                </NuxtLink>
                <span v-else class="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 text-sm text-slate-600">
                  <Lock class="h-4 w-4 shrink-0" aria-hidden="true" />
                  {{ page.title }}: your role cannot open it yet
                </span>
              </template>
            </div>

            <h3 class="mt-5 text-sm font-semibold text-slate-900">Steps</h3>
            <ol class="mt-2 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700 marker:font-semibold marker:text-slate-500">
              <li v-for="(step, i) in lesson.steps" :key="i">
                <template v-for="(part, j) in parts(step)" :key="j">
                  <strong v-if="j % 2" class="font-semibold text-slate-900">{{ part }}</strong>
                  <template v-else>{{ part }}</template>
                </template>
              </li>
            </ol>

            <h3 class="mt-5 text-sm font-semibold text-slate-900">Good to know</h3>
            <ul class="mt-2 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700">
              <li v-for="(tip, i) in lesson.tips" :key="i">
                <template v-for="(part, j) in parts(tip)" :key="j">
                  <strong v-if="j % 2" class="font-semibold text-slate-900">{{ part }}</strong>
                  <template v-else>{{ part }}</template>
                </template>
              </li>
            </ul>

            <label class="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-600">
              <input
                type="checkbox"
                class="h-5 w-5 accent-emerald-600 focus-visible:outline-none"
                :checked="isDone(lesson.id)"
                @change="setDone(lesson.id, ($event.target as HTMLInputElement).checked)"
              />
              I have done this
            </label>
          </div>
        </details>
      </li>
    </ol>
  </div>
</template>
