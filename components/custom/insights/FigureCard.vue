<script setup lang="ts">
// One of Home's figures. When it can be charted it is a button: pressing it puts it on the chart beside it, and the
// figure on the chart is the one filled in Santé green. How it moved since the days before is said in words and with an
// arrow, not by colour alone.
import type { Component } from 'vue'
import DeltaChip from '@/components/custom/insights/DeltaChip.vue'
import type { Delta } from '~/utils/insights'

defineProps<{
  label: string
  value: string
  icon: Component
  delta?: Delta | null
  /** What it was in the days before, such as "was RM 1,234.00". */
  before?: string
  /** It can be charted: the card is a button. */
  chartable?: boolean
  /** It is on the chart now. */
  selected?: boolean
}>()
const emit = defineEmits<{ select: [] }>()
</script>

<template>
  <component
    :is="chartable ? 'button' : 'div'"
    :type="chartable ? 'button' : undefined"
    :aria-pressed="chartable ? selected : undefined"
    class="flex h-full w-full flex-col rounded-2xl p-3.5 text-left transition-[background-color,box-shadow] duration-200 ease-out motion-reduce:transition-none sm:p-5 xl:p-4 2xl:p-5"
    :class="[
      selected ? 'home-card-on' : 'home-card',
      chartable ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50' : '',
      chartable && !selected ? 'hover:shadow-md hover:ring-slate-300' : '',
    ]"
    @click="chartable && emit('select')"
  >
    <span class="flex items-start justify-between gap-2">
      <span class="text-sm font-medium" :class="selected ? 'text-emerald-50' : 'text-slate-600'">{{ label }}</span>
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" :class="selected ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'" aria-hidden="true">
        <component :is="icon" class="h-4 w-4" />
      </span>
    </span>
    <!-- The amount and how it moved sit together at the foot of the card, whatever the card's height. -->
    <span class="mt-auto block pt-3">
      <span class="block break-words text-lg font-semibold tracking-tight tabular-nums sm:text-2xl xl:text-xl min-[1440px]:text-2xl" :class="selected ? 'text-white' : 'text-slate-900'">{{ value }}</span>
      <span v-if="delta || before" class="mt-1.5 flex flex-col items-start gap-1 text-xs">
        <DeltaChip v-if="delta" :delta="delta" :on="selected" />
        <!-- With no change to show its line is kept, so the amount stays level with the figures beside it. -->
        <span v-else class="h-5" aria-hidden="true" />
        <span v-if="before" :class="selected ? 'text-emerald-50' : 'text-slate-500'">{{ before }}</span>
      </span>
    </span>
  </component>
</template>
