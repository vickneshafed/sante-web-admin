<script setup lang="ts">
// What an insights page is about: the days and the outlet, in one row above everything they change. A page adds its
// own choices in the default slot and its buttons in #actions.
import { RANGES, type RangeKey } from '~/utils/insights'
import type { InsightOutlet } from '@/types/insights'

const range = defineModel<RangeKey>('range', { required: true })
const from = defineModel<string>('from', { required: true })
const to = defineModel<string>('to', { required: true })
const outlet = defineModel<string>('outlet', { required: true })
defineProps<{ today: string; outlets: InsightOutlet[]; idPrefix: string }>()
const emit = defineEmits<{ custom: [] }>()

const pill = 'min-h-[36px] rounded-md px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none'
const field = 'h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
</script>

<template>
  <div class="no-print flex flex-wrap items-center gap-2">
    <div class="inline-flex flex-wrap gap-1 rounded-lg border border-slate-300 bg-white p-1 shadow-sm" role="group" aria-label="Days">
      <button
        v-for="r in RANGES"
        :key="r.key"
        type="button"
        :aria-pressed="range === r.key"
        :class="[pill, range === r.key ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100']"
        @click="range = r.key"
      >
        {{ r.label }}
      </button>
      <button type="button" :aria-pressed="range === 'custom'" :class="[pill, range === 'custom' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100']" @click="emit('custom')">
        Pick days
      </button>
    </div>
    <div v-if="range === 'custom'" class="flex flex-wrap items-center gap-2">
      <label :for="`${idPrefix}-from`" class="text-sm font-medium text-slate-700">From</label>
      <input :id="`${idPrefix}-from`" v-model="from" type="date" :max="today" :class="[field, 'text-slate-900']" />
      <label :for="`${idPrefix}-to`" class="text-sm font-medium text-slate-700">to</label>
      <input :id="`${idPrefix}-to`" v-model="to" type="date" :max="today" :class="[field, 'text-slate-900']" />
    </div>
    <label :for="`${idPrefix}-outlet`" class="sr-only">Outlet</label>
    <select :id="`${idPrefix}-outlet`" v-model="outlet" :class="[field, 'max-w-full font-medium text-slate-800 shadow-sm']">
      <option value="">All outlets</option>
      <option v-for="o in outlets" :key="o.id" :value="o.id">
        {{ o.name }}{{ o.status === 'on-hold' ? ' (on hold)' : o.status === 'closed' ? ' (closed)' : '' }}
      </option>
    </select>
    <slot />
    <div class="flex gap-2 sm:ml-auto">
      <slot name="actions" />
    </div>
  </div>
</template>
