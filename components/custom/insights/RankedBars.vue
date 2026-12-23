<script setup lang="ts">
// A part of a whole as ranked bars, largest first, all one colour: a bar on one baseline compares better than a slice
// of a ring. The name and a note sit to the left, the amount at the bar's end. With `pickable`, a name is a button that
// gives its row's key, to look closer at that row, unless the row is `fixed`. `stacked` is for a narrow card: the name
// and the amount on one line and the bar under them, filled to the row's share of the whole; with `pickable` the whole
// row is then the button.
import type { RankedRow } from '@/types/insights'

const props = defineProps<{ rows: RankedRow[]; label: string; pickable?: boolean; stacked?: boolean }>()
const emit = defineEmits<{ pick: [key: string] }>()
const max = computed(() => Math.max(0, ...props.rows.map((r) => r.value)))
const sum = computed(() => props.rows.reduce((total, r) => total + Math.max(0, r.value), 0))
const width = (v: number) => {
  const whole = props.stacked ? sum.value : max.value
  return whole > 0 && v > 0 ? `${Math.max(1, (v / whole) * 100)}%` : '0'
}
</script>

<template>
  <ul v-if="stacked" class="flex flex-col gap-1" :aria-label="label">
    <li v-for="row in rows" :key="row.key">
      <component
        :is="pickable && !row.fixed ? 'button' : 'div'"
        :type="pickable && !row.fixed ? 'button' : undefined"
        class="-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2 text-left"
        :class="pickable && !row.fixed ? 'cursor-pointer transition-colors duration-200 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none' : ''"
        @click="pickable && !row.fixed && emit('pick', row.key)"
      >
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 break-words text-sm font-medium text-slate-900">{{ row.name }}</span>
          <span class="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{{ row.valueText }}</span>
        </span>
        <span class="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <span class="block h-2 rounded-full bg-[#00A859]" :style="{ width: width(row.value) }" />
        </span>
        <span v-if="row.detail" class="mt-1 block text-xs text-slate-500">{{ row.detail }}</span>
      </component>
    </li>
  </ul>
  <ul v-else class="flex flex-col gap-3" :aria-label="label">
    <li v-for="row in rows" :key="row.key" class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3">
      <div class="min-w-0">
        <button
          v-if="pickable && !row.fixed"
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
