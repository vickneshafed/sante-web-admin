<script setup lang="ts">
// The menu engineering matrix: each dish sold whose cost is known, placed by how many sold (across) and what one earned
// after its ingredients (up). The dashed lines are where popular and profitable begin, so a dish's corner is its place:
// stars top right, plowhorses bottom right, puzzles top left, dogs bottom left. The colour says the same again.
import type { Dish, DishClass } from '@/types/insights'
import { DISH_CLASS, count, money, moneyShort } from '~/utils/insights'

const props = withDefaults(defineProps<{ dishes: Dish[]; popularAt: number; profitableAt: number; height?: number }>(), { height: 360 })
const emit = defineEmits<{ pick: [dish: Dish] }>()

const PLACES: DishClass[] = ['star', 'plowhorse', 'puzzle', 'dog']
const groups = computed(() =>
  PLACES.map((place) => ({ place, list: props.dishes.filter((d) => d.class === place && d.unit_margin !== null) })).filter((g) => g.list.length))

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// A round step, 1, 2 or 5 times a power of ten, that cuts the span into about `parts`.
const roundStep = (span: number, parts: number) => {
  const rough = span / parts
  const power = 10 ** Math.floor(Math.log10(rough))
  return [1, 2, 5, 10].map((m) => m * power).find((step) => step >= rough) as number
}

// The axes run from round figure to round figure a little past the furthest dish and the lines, so every dot and both
// lines are in view and the ticks read RM 0, RM 5, RM 10 rather than RM 1.1, RM 4.8. Counts step by whole dishes.
const bounds = computed(() => {
  const all = groups.value.flatMap((g) => g.list)
  const margins = all.map((d) => d.unit_margin as number)
  const top = Math.max(props.profitableAt, ...margins)
  const bottom = Math.min(0, props.profitableAt, ...margins)
  const pad = (top - bottom || 1) * 0.05
  const yStep = Math.max(0.5, roundStep(top - bottom + 2 * pad, 5))
  const yMin = bottom < 0 ? Math.floor((bottom - pad) / yStep) * yStep : 0
  const yMax = Math.ceil((top + pad) / yStep) * yStep
  const right = Math.max(props.popularAt, ...all.map((d) => d.quantity)) * 1.05 || 1
  const xStep = Math.max(1, roundStep(right, 5))
  const xMax = Math.ceil(right / xStep) * xStep
  return { xMax, xTicks: Math.round(xMax / xStep), yMin, yMax, yTicks: Math.round((yMax - yMin) / yStep) }
})

const options = computed(() => {
  const b = bounds.value
  const corner = (x: number, y: number, text: string, anchor: 'start' | 'end', offsetY: number) => ({
    x, y, marker: { size: 0 },
    label: { text, textAnchor: anchor, offsetY, borderWidth: 0, style: { background: 'transparent', color: '#475569', fontSize: '12px', fontWeight: 600 } },
  })
  return {
    chart: {
      type: 'scatter', toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: false }, fontFamily: 'inherit', parentHeightOffset: 0,
      events: {
        dataPointSelection: (_e: unknown, _c: unknown, o: { seriesIndex: number; dataPointIndex: number }) => {
          const dish = groups.value[o.seriesIndex]?.list[o.dataPointIndex]
          if (dish) emit('pick', dish)
        },
      },
    },
    colors: groups.value.map((g) => DISH_CLASS[g.place].color),
    markers: { size: 6, strokeColors: '#ffffff', strokeWidth: 2, hover: { sizeOffset: 2 } },
    grid: { borderColor: '#e2e8f0', xaxis: { lines: { show: false } }, padding: { left: 4, right: 16 } },
    xaxis: {
      type: 'numeric', min: 0, max: b.xMax, tickAmount: b.xTicks,
      title: { text: 'Sold in these days', style: { color: '#64748b', fontSize: '12px', fontWeight: 500 } },
      labels: { formatter: (v: number) => count(Math.round(v)), style: { colors: '#64748b', fontSize: '12px' } },
      // No hover line: it would read as a third dashed threshold.
      axisBorder: { show: true, color: '#cbd5e1' }, axisTicks: { show: false }, tooltip: { enabled: false }, crosshairs: { show: false },
    },
    yaxis: {
      min: b.yMin, max: b.yMax, tickAmount: b.yTicks,
      title: { text: 'Earned on each, after ingredients', style: { color: '#64748b', fontSize: '12px', fontWeight: 500 } },
      labels: { formatter: (v: number) => moneyShort(v), style: { colors: '#64748b', fontSize: '12px' } },
    },
    annotations: {
      xaxis: [{ x: props.popularAt, borderColor: '#64748b', strokeDashArray: 5 }],
      yaxis: [{ y: props.profitableAt, borderColor: '#64748b', strokeDashArray: 5 }],
      points: [
        corner(b.xMax, b.yMax, 'Stars', 'end', 18),
        corner(b.xMax, b.yMin, 'Plowhorses', 'end', 0),
        corner(0, b.yMax, 'Puzzles', 'start', 18),
        corner(0, b.yMin, 'Dogs', 'start', 0),
      ],
    },
    legend: { show: true, position: 'top', horizontalAlign: 'left', fontSize: '13px', labels: { colors: '#334155' }, itemMargin: { horizontal: 10, vertical: 4 } },
    dataLabels: { enabled: false },
    states: { hover: { filter: { type: 'none' } }, active: { filter: { type: 'none' } } },
    tooltip: {
      custom: ({ seriesIndex, dataPointIndex }: { seriesIndex: number; dataPointIndex: number }) => {
        const d = groups.value[seriesIndex]?.list[dataPointIndex]
        if (!d) return ''
        return `<div class="max-w-[16rem] whitespace-normal px-3 py-2 text-sm text-slate-800">
          <p class="font-semibold text-slate-900">${escape(d.name)}</p>
          <p>${DISH_CLASS[d.class].label}: ${escape(DISH_CLASS[d.class].hint)}</p>
          <p>${count(d.quantity)} sold · ${money(d.unit_margin ?? 0)} earned on each</p>
          <p>${money(d.gross_profit ?? 0)} gross profit · ${money(d.sales)} of sales</p>
        </div>`
      },
    },
  }
})

const series = computed(() =>
  groups.value.map((g) => ({
    name: `${DISH_CLASS[g.place].plural} (${g.list.length})`,
    data: g.list.map((d) => ({ x: d.quantity, y: Math.round((d.unit_margin as number) * 100) / 100 })),
  })))
</script>

<template>
  <ClientOnly>
    <apexchart type="scatter" :height="height" :options="options" :series="series" />
    <template #fallback>
      <div :style="{ height: `${height}px` }" />
    </template>
  </ClientOnly>
</template>
