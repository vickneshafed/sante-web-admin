<script setup lang="ts">
// One figure of a page of figures: its name, its value, how it moved since the days before (an arrow and a word as
// well as a colour), what it was then, and a caution when the figure leaves something out.
import { Info, TriangleAlert } from 'lucide-vue-next'
import DeltaChip from '@/components/custom/insights/DeltaChip.vue'
import type { Delta } from '~/utils/insights'

defineProps<{
  label: string
  value: string
  delta?: Delta | null
  /** What it was in the days before, such as "Was RM 1,234.00". */
  before?: string
  /** A caution, such as a cost known for only part of the sales. */
  note?: string
  /** How the figure is worked out, for the (i) next to its name. */
  help?: string
  /** The page that has the detail. */
  to?: string
}>()

const NuxtLink = resolveComponent('NuxtLink')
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
      <DeltaChip v-if="delta" :delta="delta" class="shrink-0" />
    </div>
    <p class="text-2xl font-semibold text-slate-900">{{ value }}</p>
    <p v-if="before" class="text-xs text-slate-500">{{ before }}</p>
    <p v-if="note" class="flex items-start gap-1 text-xs text-amber-800">
      <TriangleAlert class="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{{ note }}</span>
    </p>
  </component>
</template>
