<script setup lang="ts">
// A part of a whole as ranked bars, largest first, all one colour: a bar on one baseline compares better than a slice
// of a ring. The name and a note sit to the left, the amount at the bar's end. With `pickable`, a name is a button that
// gives its row's key, to look closer at that row.
import type { RankedRow } from '@/types/insights'

const props = defineProps<{ rows: RankedRow[]; label: string; pickable?: boolean }>()
const emit = defineEmits<{ pick: [key: string] }>()
const max = computed(() => Math.max(0, ...props.rows.map((r) => r.value)))
const width = (v: number) => (max.value > 0 && v > 0 ? `${Math.max(1, (v / max.value) * 100)}%` : '0')
</script>

<template>
  <ul class="flex flex-col gap-3" :aria-label="label">
    <li v-for="row in rows" :key="row.key" class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3">
      <div class="min-w-0">
        <button
          v-if="pickable"
          type="button"
          class="block max-w-full truncate text-left text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          @click="emit('pick', row.key)"
        >
          {{ row.name }}
        </button>
        <p v-else class="truncate text-sm font-medium text-slate-900">{{ row.name }}</p>
        <p v-if="row.detail" class="text-xs text-slate-500">{{ row.detail }}</p>
      </div>
      <div class="flex h-6 items-center border-l border-slate-300" aria-hidden="true">
        <div class="h-3 rounded-r bg-[#00A859]" :style="{ width: width(row.value) }" />
      </div>
      <p class="text-right text-sm font-semibold tabular-nums text-slate-900">{{ row.valueText }}</p>
    </li>
  </ul>
</template>
