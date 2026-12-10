<script setup lang="ts">
// A part of a whole as ranked bars, largest first, all one colour: a bar on one baseline compares better than a slice
// of a ring. The name and a note sit to the left, the amount at the bar's end.
import type { RankedRow } from '@/types/insights'

const props = defineProps<{ rows: RankedRow[]; label: string }>()
const max = computed(() => Math.max(0, ...props.rows.map((r) => r.value)))
const width = (v: number) => (max.value > 0 && v > 0 ? `${Math.max(1, (v / max.value) * 100)}%` : '0')
</script>

<template>
  <ul class="flex flex-col gap-3" :aria-label="label">
    <li v-for="row in rows" :key="row.key" class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-medium text-slate-900">{{ row.name }}</p>
        <p v-if="row.detail" class="text-xs text-slate-500">{{ row.detail }}</p>
      </div>
      <div class="flex h-6 items-center border-l border-slate-300" aria-hidden="true">
        <div class="h-3 rounded-r bg-[#00A859]" :style="{ width: width(row.value) }" />
      </div>
      <p class="text-right text-sm font-semibold tabular-nums text-slate-900">{{ row.valueText }}</p>
    </li>
  </ul>
</template>
