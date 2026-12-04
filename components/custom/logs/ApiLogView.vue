<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Copy, Download, RefreshCw, Search, XCircle } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast/use-toast'
import type { ApiLogLine, ApiLogOutlet, ApiLogQuery, ApiLogSource, ApiLogSummary } from '@/types/api_log'

const props = defineProps<{ source: ApiLogSource }>()

const TEXT: Record<ApiLogSource, { title: string; what: string; empty: string; thing: string }> = {
  pos: {
    title: 'POS log',
    what: 'Every call the POS makes to Santé, except its 15-second order polls. It shows what the POS changed, and when.',
    empty: 'The POS has not made a call yet.',
    thing: 'call',
  },
  payment: {
    title: 'Payment log',
    what: 'Every call a bank or payment provider makes to Santé. It shows whether a payment result reached us.',
    empty: 'No bank or payment provider has called yet.',
    thing: 'call',
  },
  app: {
    title: 'App log',
    what: 'Every call from the customer app that failed. Calls that worked are not kept.',
    empty: 'No app call has failed.',
    thing: 'failed call',
  },
}
const text = computed(() => TEXT[props.source])

const PAGE_SIZES = [25, 50, 100, 200]
const EXPORT_LIMIT = 2000
const REFRESH_EVERY_MS = 15_000

const { listApiLogs, summarizeApiLogs } = useApiLogs()
const { toast } = useToast()

// What is on the screen
const lines = ref<ApiLogLine[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const listError = ref('')
const summary = ref<ApiLogSummary | null>(null)
const summaryError = ref('')
const selected = ref<ApiLogLine | null>(null)

// What was asked for
const page = ref(1)
const pageSize = ref(50)
const outletId = ref('')
const fromDate = ref('')
const toDate = ref('')
const problemsOnly = ref(false)
const typed = ref('')
const search = ref('') // what was typed, once the typing stopped

const live = ref(false)
const exporting = ref(false)
const now = ref(Date.now())

const filtered = computed(() => !!(outletId.value || fromDate.value || toDate.value || problemsOnly.value || search.value))

const errorText = (e: unknown) => {
  const err = e as { data?: { message?: string }; message?: string }
  return err?.data?.message || err?.message || 'Something went wrong.'
}

// A date field gives a day. The list wants the moments that day starts and ends, in this browser's time zone.
const dayEdge = (day: string, end: boolean) => {
  if (!day) return undefined
  const [y, m, d] = day.split('-').map(Number)
  return (end ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d)).toISOString()
}

const query = (pageNumber: number, size: number): ApiLogQuery => ({
  source: props.source,
  outlet_id: outletId.value || undefined,
  from: dayEdge(fromDate.value, false),
  to: dayEdge(toDate.value, true),
  problems_only: problemsOnly.value || undefined,
  search: search.value || undefined,
  page: pageNumber,
  page_size: size,
})

// Only the newest request may fill the screen: an older, slower answer must not overwrite it.
let listRequest = 0
const loadList = async (quiet = false) => {
  const request = ++listRequest
  if (!quiet) loading.value = true
  try {
    const res = await listApiLogs(query(page.value, pageSize.value))
    if (request !== listRequest) return
    lines.value = res.data
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.total_pages)
    listError.value = ''
  } catch (e) {
    if (request === listRequest) listError.value = errorText(e)
  } finally {
    if (request === listRequest) loading.value = false
  }
}

let summaryRequest = 0
const loadSummary = async () => {
  const request = ++summaryRequest
  try {
    const res = await summarizeApiLogs(props.source)
    if (request !== summaryRequest) return
    summary.value = res
    summaryError.value = ''
  } catch (e) {
    if (request === summaryRequest) summaryError.value = errorText(e)
  }
}

const refresh = () => {
  loadSummary()
  loadList()
}

const clearFilters = () => {
  outletId.value = ''
  fromDate.value = ''
  toDate.value = ''
  problemsOnly.value = false
  typed.value = ''
  search.value = ''
}

// A new filter starts again from the first page. Changing the page then loads; if it was already 1, load here.
watch([outletId, fromDate, toDate, problemsOnly, search, pageSize], () => {
  if (page.value === 1) loadList()
  else page.value = 1
})
watch(page, () => loadList())

let typing: ReturnType<typeof setTimeout> | undefined
watch(typed, (value) => {
  clearTimeout(typing)
  typing = setTimeout(() => (search.value = value.trim()), 400)
})

// The same screen serves the three logs, so a move between them starts clean.
watch(() => props.source, () => {
  lines.value = []
  total.value = 0
  summary.value = null
  selected.value = null
  const wasClean = !filtered.value && page.value === 1
  clearFilters()
  page.value = 1
  loadSummary()
  if (wasClean) loadList()
})

let ticker: ReturnType<typeof setInterval> | undefined
let refresher: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  refresh()
  ticker = setInterval(() => (now.value = Date.now()), 5000)
  // Whether the POS is connected goes stale fast, so the summary is always kept fresh. The list only moves under
  // someone's eyes when they asked for it with "Live".
  refresher = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    loadSummary()
    if (live.value && page.value === 1 && !selected.value) loadList(true)
  }, REFRESH_EVERY_MS)
})
onBeforeUnmount(() => {
  clearInterval(ticker)
  clearInterval(refresher)
  clearTimeout(typing)
})

// Words and numbers
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

const ago = (iso: string | null | undefined) => {
  if (!iso) return ''
  const seconds = Math.max(0, Math.round((now.value - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds} s ago`
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`
  return `${plural(Math.round(seconds / 86400), 'day')} ago`
}

const shortTime = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const fullTime = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'short',
})
const at = (iso: string) => shortTime.format(new Date(iso))
const atFull = (iso: string) => fullTime.format(new Date(iso))

const took = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`)

const RESULT = {
  ok: { label: 'OK', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', icon: CheckCircle2 },
  warning: { label: 'Warning', badge: 'bg-amber-50 text-amber-800 ring-amber-200', icon: AlertTriangle },
  error: { label: 'Failed', badge: 'bg-red-50 text-red-700 ring-red-200', icon: XCircle },
} as const
const result = (line: ApiLogLine) => RESULT[line.status] ?? RESULT.error
const resultText = (line: ApiLogLine) =>
  line.status === 'error' ? `Failed (HTTP ${line.http_status}${line.error_code ? `, ${line.error_code}` : ''})` : result(line).label

const headline = computed(() => {
  const s = summary.value
  if (!s) return ''
  if (props.source === 'app') {
    return s.problems_24h ? `${plural(s.problems_24h, 'app call')} failed in the last 24 hours.` : 'No app call failed in the last 24 hours.'
  }
  const calls = `${plural(s.calls_24h, 'call')} in the last 24 hours, ${s.problems_24h ? `${s.problems_24h.toLocaleString()} with a problem` : 'none with a problem'}.`
  if (props.source !== 'pos' || !s.outlets.length) return calls
  const connected = s.outlets.filter((o) => o.polling).length
  const outlets = connected === s.outlets.length ? `The POS is connected at all ${plural(s.outlets.length, 'outlet')}.` : `The POS is connected at ${connected} of ${plural(s.outlets.length, 'outlet')}.`
  return `${outlets} ${calls}`
})

const connection = (o: ApiLogOutlet) => {
  if (o.polling) return { label: 'Connected', dot: 'bg-emerald-500', text: 'text-emerald-700', note: `Asked for orders ${ago(o.last_poll_at)}` }
  if (o.last_poll_at) return { label: 'Not connected', dot: 'bg-red-500', text: 'text-red-700', note: `Last asked for orders ${ago(o.last_poll_at)}` }
  return { label: 'Never connected', dot: 'bg-slate-300', text: 'text-slate-500', note: 'The POS has not asked for this outlet\'s orders yet' }
}

const firstShown = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0))
const lastShown = computed(() => Math.min(total.value, page.value * pageSize.value))

// The details of one line, sorted into what reads best: warnings, then single values, then lists.
type Detail = { key: string; label: string; kind: 'value' | 'list' | 'pairs' | 'json'; value?: string; items?: string[]; pairs?: [string, string][] }
const LABELS: Record<string, string> = {
  request: 'What was asked',
  params: 'Ids in the address',
  warnings: 'Warnings',
  categories: 'Categories in this sync',
  images_missing_names: 'Images named by the POS but not uploaded yet',
  images_missing: 'Images not uploaded yet',
}
// The counts of a menu sync, in the order they read best. Anything else follows in the order it came.
const FACT_ORDER = ['items_sent', 'items_received', 'items_created', 'items_updated', 'items_hidden', 'categories_sent', 'categories_removed', 'images_linked', 'images_missing', 'full_sync', 'dry_run']
const labelOf = (key: string) => LABELS[key] ?? (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' ')
const isPlain = (v: unknown) => ['string', 'number', 'boolean'].includes(typeof v)
const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))

const details = computed<Detail[]>(() => {
  const rows: Detail[] = []
  for (const [key, value] of Object.entries(selected.value?.details ?? {})) {
    const label = labelOf(key)
    if (isPlain(value)) rows.push({ key, label, kind: 'value', value: show(value) })
    else if (Array.isArray(value) && value.every(isPlain)) {
      if (value.length) rows.push({ key, label, kind: 'list', items: value.map(show) })
    } else if (value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(isPlain)) {
      rows.push({ key, label, kind: 'pairs', pairs: Object.entries(value).map(([k, v]) => [labelOf(k), show(v)]) })
    } else if (value !== null) rows.push({ key, label, kind: 'json', value: JSON.stringify(value, null, 2) })
  }
  const order = (d: Detail) => (d.key === 'warnings' ? 0 : d.key === 'request' ? 1 : d.kind === 'list' ? 2 : 3)
  return rows.sort((a, b) => order(a) - order(b))
})
// Single values, such as the counts of a menu sync, read best as one short list.
const factRank = (key: string) => (FACT_ORDER.includes(key) ? FACT_ORDER.indexOf(key) : FACT_ORDER.length)
const facts = computed(() => details.value.filter((d) => d.kind === 'value' && d.key !== 'request').sort((a, b) => factRank(a.key) - factRank(b.key)))
const sections = computed(() => details.value.filter((d) => d.kind !== 'value' || d.key === 'request'))

const asText = (line: ApiLogLine) =>
  [
    `${TEXT[line.source].title}, ${atFull(line.created_at)}`,
    line.message,
    `Result: ${resultText(line)}`,
    `Call: ${line.endpoint} ${line.path}`,
    line.outlet_name && `Outlet: ${line.outlet_name}`,
    line.actor && `By: ${line.actor}`,
    line.client && `Client: ${line.client}`,
    `Took: ${took(line.duration_ms)}`,
    line.details && `Details: ${JSON.stringify(line.details, null, 2)}`,
  ].filter(Boolean).join('\n')

const copy = async (line: ApiLogLine) => {
  try {
    await navigator.clipboard.writeText(asText(line))
    toast({ title: 'Copied', description: 'The line is on the clipboard as text.' })
  } catch {
    toast({ title: 'Could not copy', description: 'The browser did not allow it.', variant: 'destructive' })
  }
}

// A cell that starts like a formula would run in a spreadsheet, so it is made plain text.
const csvCell = (value: unknown) => {
  let cell = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`
  return `"${cell.replace(/"/g, '""')}"`
}

const exportCsv = async () => {
  exporting.value = true
  try {
    const all: ApiLogLine[] = []
    for (let p = 1; all.length < EXPORT_LIMIT; p++) {
      const res = await listApiLogs(query(p, 200))
      all.push(...res.data)
      if (p >= res.meta.total_pages || !res.data.length) break
    }
    const head = ['Time', 'Outlet', 'Result', 'HTTP', 'What happened', 'Error code', 'Call', 'Address', 'By', 'Client', 'Took (ms)', 'Details']
    const rows = all.slice(0, EXPORT_LIMIT).map((l) =>
      [new Date(l.created_at).toISOString(), l.outlet_name, result(l).label, l.http_status, l.message, l.error_code, l.endpoint, l.path, l.actor, l.client, l.duration_ms, l.details ? JSON.stringify(l.details) : '']
        .map(csvCell).join(','))
    const blob = new Blob(['﻿' + [head.map(csvCell).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `sante-${props.source}-log-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
    if (total.value > EXPORT_LIMIT) {
      toast({ title: `Exported the newest ${EXPORT_LIMIT.toLocaleString()} lines`, description: `${total.value.toLocaleString()} lines match. Narrow the dates to export the rest.` })
    }
  } catch (e) {
    toast({ title: 'Could not export', description: errorText(e), variant: 'destructive' })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="w-full min-h-screen px-6 pt-6 pb-16">
    <!-- Title -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-500">Logs</p>
        <h1 class="text-2xl font-bold text-[#011B1F]">{{ text.title }}</h1>
        <p class="mt-1 max-w-2xl text-sm text-slate-500">{{ text.what }}</p>
      </div>
      <div class="flex items-center gap-2">
        <label class="mr-1 flex cursor-pointer items-center gap-2 text-sm text-slate-600" title="Reload the list every 15 seconds">
          <Switch :checked="live" @update:checked="live = $event" />
          Live
        </label>
        <Button variant="outline" size="sm" :disabled="loading" @click="refresh">
          <RefreshCw class="mr-1.5 h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
          Refresh
        </Button>
        <Button variant="outline" size="sm" :disabled="exporting || !total" @click="exportCsv">
          <Download class="mr-1.5 h-3.5 w-3.5" />
          {{ exporting ? 'Exporting…' : 'Export' }}
        </Button>
      </div>
    </div>

    <!-- The last 24 hours in one sentence -->
    <p v-if="summaryError" role="alert" class="mt-5 text-sm text-red-600">
      Could not load the summary: {{ summaryError }}
      <button type="button" class="underline" @click="loadSummary">Try again</button>
    </p>
    <template v-else-if="summary">
      <p class="mt-5 text-sm font-medium text-slate-800">{{ headline }}</p>

      <!-- Is the POS connected at each outlet? -->
      <div v-if="source === 'pos' && summary.outlets.length" class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <button
          v-for="o in summary.outlets"
          :key="o.outlet_id"
          type="button"
          class="rounded-2xl border bg-white p-4 text-left shadow-sm transition-colors hover:border-slate-300"
          :class="outletId === o.outlet_id ? 'border-primary ring-1 ring-primary' : 'border-slate-200'"
          :aria-pressed="outletId === o.outlet_id"
          :title="outletId === o.outlet_id ? 'Show all outlets' : 'Show only this outlet'"
          @click="outletId = outletId === o.outlet_id ? '' : o.outlet_id"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="truncate text-sm font-semibold text-slate-900">{{ o.outlet_name }}</span>
            <span class="flex shrink-0 items-center gap-1.5 text-xs font-medium" :class="connection(o).text">
              <span class="h-2 w-2 rounded-full" :class="connection(o).dot" />
              {{ connection(o).label }}
            </span>
          </div>
          <p class="mt-1 text-xs text-slate-500">{{ connection(o).note }}</p>
          <p v-if="o.last_status" class="mt-1 text-xs text-slate-500">Last order status: {{ o.last_status }}, {{ ago(o.last_status_at) }}</p>
          <p v-if="o.problems_24h" class="mt-2 truncate text-xs text-red-700" :title="o.last_problem">
            {{ plural(o.problems_24h, 'problem') }} in 24 hours. Last: {{ o.last_problem }}
          </p>
          <p v-else class="mt-2 text-xs text-slate-400">No problems in 24 hours</p>
        </button>
      </div>

      <button
        v-if="summary.last_sync"
        type="button"
        class="mt-3 flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm hover:border-slate-300"
        @click="selected = summary.last_sync"
      >
        <span class="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Last menu sync</span>
        <span class="shrink-0 text-sm text-slate-500">{{ ago(summary.last_sync.created_at) }}</span>
        <span class="min-w-0 flex-1 truncate text-sm text-slate-800">{{ summary.last_sync.message }}</span>
        <ChevronRight class="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      <div v-if="summary.top_problems.length" class="mt-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Most frequent problems, last 24 hours</h2>
        <ul class="mt-2 space-y-1">
          <li v-for="p in summary.top_problems" :key="p.endpoint + p.message">
            <button type="button" class="flex w-full items-baseline gap-2 text-left text-sm hover:underline" title="Show these lines" @click="typed = p.message; problemsOnly = true">
              <span class="w-10 shrink-0 text-right font-semibold tabular-nums text-red-700">{{ p.count.toLocaleString() }}×</span>
              <span class="min-w-0 flex-1 truncate text-slate-800">{{ p.message }}</span>
              <span class="shrink-0 text-xs text-slate-400">last {{ ago(p.last_at) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </template>
    <div v-else class="mt-5 space-y-3">
      <Skeleton class="h-5 w-96 max-w-full" />
      <Skeleton v-if="source === 'pos'" class="h-24 w-full rounded-2xl" />
    </div>

    <!-- Filters -->
    <div class="mt-6 flex flex-wrap items-end gap-3">
      <label class="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
        Search
        <span class="relative">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input v-model="typed" type="search" placeholder="Message, order id, item or category name…" class="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
        </span>
      </label>
      <label v-if="source === 'pos' && summary?.outlets.length" class="flex flex-col gap-1 text-xs font-medium text-slate-500">
        Outlet
        <select v-model="outletId" class="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary">
          <option value="">All outlets</option>
          <option v-for="o in summary.outlets" :key="o.outlet_id" :value="o.outlet_id">{{ o.outlet_name }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-slate-500">
        From
        <input v-model="fromDate" type="date" :max="toDate || undefined" class="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-slate-500">
        To
        <input v-model="toDate" type="date" :min="fromDate || undefined" class="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
      </label>
      <label v-if="source !== 'app'" class="flex h-10 cursor-pointer items-center gap-2 text-sm text-slate-600">
        <Switch :checked="problemsOnly" @update:checked="problemsOnly = $event" />
        Problems only
      </label>
      <button v-if="filtered || typed" type="button" class="h-10 text-sm font-medium text-primary hover:underline" @click="clearFilters">Clear filters</button>
    </div>

    <!-- The lines -->
    <p v-if="listError" role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      Could not load the lines: {{ listError }}
      <button type="button" class="underline" @click="loadList()">Try again</button>
    </p>

    <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" class="whitespace-nowrap px-4 py-3">Time</th>
              <th v-if="source === 'pos'" scope="col" class="px-4 py-3">Outlet</th>
              <th scope="col" class="px-4 py-3">Result</th>
              <th scope="col" class="px-4 py-3">What happened</th>
              <th scope="col" class="px-4 py-3">By</th>
              <th scope="col" class="px-4 py-3 text-right">Took</th>
            </tr>
          </thead>
          <tbody v-if="loading && !lines.length">
            <tr v-for="n in 8" :key="n" class="border-b border-slate-100 last:border-0">
              <td :colspan="source === 'pos' ? 6 : 5" class="px-4 py-3"><Skeleton class="h-5 w-full" /></td>
            </tr>
          </tbody>
          <tbody v-else-if="lines.length" :class="{ 'opacity-60': loading }">
            <tr
              v-for="line in lines"
              :key="line.id"
              class="cursor-pointer border-b border-slate-100 align-top last:border-0 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
              tabindex="0"
              @click="selected = line"
              @keydown.enter="selected = line"
            >
              <td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700" :title="atFull(line.created_at)">
                {{ at(line.created_at) }}
                <span class="block text-xs text-slate-400">{{ ago(line.created_at) }}</span>
              </td>
              <td v-if="source === 'pos'" class="max-w-[180px] truncate whitespace-nowrap px-4 py-3 text-slate-700" :title="line.outlet_name">{{ line.outlet_name || 'All outlets' }}</td>
              <td class="px-4 py-3">
                <span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="result(line).badge">
                  <component :is="result(line).icon" class="h-3.5 w-3.5" />
                  {{ result(line).label }}
                  <template v-if="line.status === 'error'">{{ line.http_status }}</template>
                </span>
              </td>
              <td class="max-w-[520px] px-4 py-3">
                <span class="line-clamp-2 text-slate-900">{{ line.message }}</span>
                <span class="mt-0.5 block truncate font-mono text-xs text-slate-400">{{ line.path }}</span>
              </td>
              <td class="max-w-[200px] px-4 py-3 text-slate-600">
                <span class="block truncate">{{ line.actor || '—' }}</span>
                <span v-if="line.client" class="block truncate text-xs text-slate-400" :title="line.client">{{ line.client }}</span>
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">{{ took(line.duration_ms) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!loading && !lines.length && !listError" class="px-6 py-14 text-center">
        <p class="text-sm font-medium text-slate-800">{{ filtered ? 'No line matches these filters.' : text.empty }}</p>
        <button v-if="filtered" type="button" class="mt-2 text-sm font-medium text-primary hover:underline" @click="clearFilters">Clear filters</button>
      </div>

      <div v-if="total" class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
        <span>{{ firstShown.toLocaleString() }}–{{ lastShown.toLocaleString() }} of {{ plural(total, text.thing) }}</span>
        <div class="flex items-center gap-2">
          <label class="flex items-center gap-2">
            <span class="text-slate-500">Rows</span>
            <select v-model.number="pageSize" class="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-primary">
              <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <Button variant="outline" size="sm" :disabled="page <= 1 || loading" aria-label="Previous page" @click="page--"><ChevronLeft class="h-4 w-4" /></Button>
          <span class="tabular-nums">Page {{ page.toLocaleString() }} of {{ totalPages.toLocaleString() }}</span>
          <Button variant="outline" size="sm" :disabled="page >= totalPages || loading" aria-label="Next page" @click="page++"><ChevronRight class="h-4 w-4" /></Button>
        </div>
      </div>
    </div>

    <!-- One line in full -->
    <Sheet :open="!!selected" @update:open="(open: boolean) => { if (!open) selected = null }">
      <SheetContent side="right" class="w-full overflow-y-auto sm:max-w-xl">
        <template v-if="selected">
          <SheetHeader>
            <SheetTitle class="pr-6 text-left text-base leading-snug text-slate-900">{{ selected.message }}</SheetTitle>
            <SheetDescription class="text-left">{{ atFull(selected.created_at) }} ({{ ago(selected.created_at) }})</SheetDescription>
          </SheetHeader>

          <div class="mt-4 flex items-center gap-2">
            <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="result(selected).badge">
              <component :is="result(selected).icon" class="h-3.5 w-3.5" />
              {{ resultText(selected) }}
            </span>
            <Button variant="outline" size="sm" class="ml-auto" @click="copy(selected)">
              <Copy class="mr-1.5 h-3.5 w-3.5" />
              Copy as text
            </Button>
          </div>

          <dl class="mt-5 grid grid-cols-[110px_1fr] gap-x-4 gap-y-2 text-sm">
            <dt class="text-slate-500">Call</dt>
            <dd class="min-w-0 break-words text-slate-900">{{ selected.endpoint }}</dd>
            <dt class="text-slate-500">Address</dt>
            <dd class="min-w-0 break-all font-mono text-xs leading-5 text-slate-700">{{ selected.path }}</dd>
            <template v-if="selected.source === 'pos'">
              <dt class="text-slate-500">Outlet</dt>
              <dd class="text-slate-900">{{ selected.outlet_name || 'All outlets' }}</dd>
            </template>
            <dt class="text-slate-500">By</dt>
            <dd class="min-w-0 break-words text-slate-900">{{ selected.actor || 'Not signed in' }}</dd>
            <template v-if="selected.client">
              <dt class="text-slate-500">Client</dt>
              <dd class="min-w-0 break-words text-slate-700">{{ selected.client }}</dd>
            </template>
            <dt class="text-slate-500">Took</dt>
            <dd class="text-slate-900">{{ took(selected.duration_ms) }}</dd>
          </dl>

          <template v-if="facts.length">
            <h3 class="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">In numbers</h3>
            <dl class="mt-1 grid grid-cols-[160px_1fr] gap-x-4 gap-y-1 text-sm">
              <template v-for="f in facts" :key="f.key">
                <dt class="text-slate-500">{{ f.label }}</dt>
                <dd class="tabular-nums text-slate-900">{{ f.value }}</dd>
              </template>
            </dl>
          </template>

          <div v-for="d in sections" :key="d.key" class="mt-5">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">{{ d.label }}</h3>
            <p v-if="d.kind === 'value'" class="mt-1 text-sm text-slate-900">{{ d.value }}</p>
            <ul v-else-if="d.kind === 'list' && d.key === 'warnings'" class="mt-1 space-y-1">
              <li v-for="(item, i) in d.items" :key="i" class="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
                <span class="min-w-0 break-words">{{ item }}</span>
              </li>
            </ul>
            <div v-else-if="d.kind === 'list'" class="mt-1 flex flex-wrap gap-1.5">
              <span v-for="(item, i) in d.items" :key="i" class="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{{ item }}</span>
            </div>
            <dl v-else-if="d.kind === 'pairs'" class="mt-1 grid grid-cols-[110px_1fr] gap-x-4 gap-y-1 text-sm">
              <template v-for="[k, v] in d.pairs" :key="k">
                <dt class="text-slate-500">{{ k }}</dt>
                <dd class="min-w-0 break-all font-mono text-xs leading-5 text-slate-700">{{ v }}</dd>
              </template>
            </dl>
            <pre v-else class="mt-1 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{{ d.value }}</pre>
          </div>
        </template>
      </SheetContent>
    </Sheet>
  </div>
</template>
