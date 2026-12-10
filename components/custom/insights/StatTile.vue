<script setup lang="ts">
// One figure of the Command Center: its name, its value, how it moved since the days before (an arrow and a word as
// well as a colour), what it was then, a caution when the figure leaves something out, and its trend over the days.
import { ArrowDownRight, ArrowUpRight, Info, Minus, TriangleAlert } from 'lucide-vue-next'
import { sparkArea, sparkPath, type Delta } from '~/utils/insights'

const props = defineProps<{
  label: string
  value: string
  delta?: Delta | null
  /** What it was in the days before, such as "Was RM 1,234.00". */
  before?: string
  /** A caution, such as a cost known for only part of the sales. */
  note?: string
  /** How the figure is worked out, for the (i) next to its name. */
  help?: string
  /** One value per day; null where there is none (an average on a day without orders). */
  points?: (number | null)[]
  /** The page that has the detail. */
  to?: string
}>()

const NuxtLink = resolveComponent('NuxtLink')
const W = 120
const H = 32
const line = computed(() => (props.points ? sparkPath(props.points, W, H) : ''))
const wash = computed(() => (props.points ? sparkArea(props.points, W, H) : ''))

const TONE = {
  good: 'bg-emerald-50 text-emerald-800',
  bad: 'bg-red-50 text-red-700',
  neutral: 'bg-slate-100 text-slate-700',
}
const SAID = { good: 'better than before', bad: 'worse than before', neutral: 'the same as before' }
</script>

<template>
  <component
    :is="to ? NuxtLink : 'div'"
    :to="to"
    class="app-card flex h-full flex-col gap-1.5 p-4"
    :class="to ? 'transition-colors duration-200 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none' : ''"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="flex items-center gap-1 text-sm font-medium text-slate-600">
        {{ label }}
        <span v-if="help" :title="help" class="inline-flex text-slate-400">
          <Info class="h-3.5 w-3.5" aria-hidden="true" />
          <span class="sr-only">{{ help }}</span>
        </span>
      </p>
      <span v-if="delta" class="inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold" :class="TONE[delta.tone]">
        <ArrowUpRight v-if="delta.direction === 'up'" class="h-3.5 w-3.5" aria-hidden="true" />
        <ArrowDownRight v-else-if="delta.direction === 'down'" class="h-3.5 w-3.5" aria-hidden="true" />
        <Minus v-else class="h-3.5 w-3.5" aria-hidden="true" />
        <span class="sr-only">{{ delta.direction === 'up' ? 'Up' : delta.direction === 'down' ? 'Down' : '' }}</span>
        {{ delta.text }}
        <span class="sr-only">, {{ SAID[delta.tone] }}</span>
      </span>
    </div>
    <p class="text-2xl font-semibold text-slate-900">{{ value }}</p>
    <p v-if="before" class="text-xs text-slate-500">{{ before }}</p>
    <p v-if="note" class="flex items-start gap-1 text-xs text-amber-800">
      <TriangleAlert class="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{{ note }}</span>
    </p>
    <svg v-if="line" :viewBox="`-2 -2 ${W + 4} ${H + 4}`" preserveAspectRatio="none" class="mt-auto h-8 w-full pt-1" aria-hidden="true">
      <path v-if="wash" :d="wash" fill="#00A859" fill-opacity="0.1" />
      <path :d="line" fill="none" stroke="#00A859" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
    </svg>
  </component>
</template>
