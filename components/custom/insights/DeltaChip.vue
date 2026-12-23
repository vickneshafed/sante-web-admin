<script setup lang="ts">
// How a figure moved since the days before: an arrow and its size, and for a screen reader whether that is better or
// worse, so it is never said by colour alone. `on` is for a figure that is filled in green.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-vue-next'
import type { Delta } from '~/utils/insights'

defineProps<{ delta: Delta; on?: boolean }>()

const TONE = {
  good: 'bg-emerald-50 text-emerald-800',
  bad: 'bg-red-50 text-red-700',
  neutral: 'bg-slate-100 text-slate-700',
}
const SAID = { good: 'better than before', bad: 'worse than before', neutral: 'the same as before' }
</script>

<template>
  <span class="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold" :class="on ? 'bg-black/20 text-white' : TONE[delta.tone]">
    <ArrowUpRight v-if="delta.direction === 'up'" class="h-3.5 w-3.5" aria-hidden="true" />
    <ArrowDownRight v-else-if="delta.direction === 'down'" class="h-3.5 w-3.5" aria-hidden="true" />
    <Minus v-else class="h-3.5 w-3.5" aria-hidden="true" />
    <span class="sr-only">{{ delta.direction === 'up' ? 'Up' : delta.direction === 'down' ? 'Down' : '' }}</span>
    {{ delta.text }}
    <span class="sr-only">, {{ SAID[delta.tone] }}</span>
  </span>
</template>
