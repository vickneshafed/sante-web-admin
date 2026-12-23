<script setup lang="ts">
// A figure over time as columns, one a day (or an hour). When the days before are given they are a dashed line over the
// columns: the same number of days, laid over them. One axis. The tooltip names the day of each and gives both values.
// With `pickable`, a click anywhere in a day's column gives that day's index.
const props = defineProps<{
  /** Under each point on the axis, such as "1 Dec". */
  labels: string[]
  /** At the top of the tooltip, such as "Tue, 1 Dec 2026". */
  titles: string[]
  /** A null is a gap: a day with nothing to work the figure out from. */
  current: (number | null)[]
  previous?: (number | null)[]
  /** The day of each earlier point, for its line in the tooltip. */
  previousTitles?: string[]
  name: string
  format: (v: number) => string
  axis: (v: number) => string
  height: number
  pickable?: boolean
}>()
const emit = defineEmits<{ pick: [index: number] }>()

const GREEN = '#00A859' // Santé green: these days
const GREY = '#64748b' // slate 500: the days before, the context

const stillness = ref(false)
onMounted(() => {
  stillness.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})

// Columns alone are a bar chart; with the dashed line the library wants a line chart that holds columns.
const kind = computed(() => (props.previous ? 'line' : 'bar'))

// Which day a click lands on. Only the plot counts: the legend above it and the labels around it are not days. The
// plot is split into one slot per day (the axis below asks for that), so the whole column counts, not just its bar.
type Drawn = { el: HTMLElement; w: { globals: { translateX: number; translateY: number; gridWidth: number; gridHeight: number } } }
const dayAt = (event: MouseEvent, chart: Drawn) => {
  const box = chart.el.querySelector('svg')?.getBoundingClientRect()
  const n = props.current.length
  if (!box || !n) return -1
  const { translateX, translateY, gridWidth, gridHeight } = chart.w.globals
  const x = event.clientX - box.left - translateX
  const y = event.clientY - box.top - translateY
  return x >= 0 && x < gridWidth && y >= 0 && y <= gridHeight ? Math.floor(x / (gridWidth / n)) : -1
}

const options = computed(() => {
  const n = props.current.length
  const mixed = kind.value === 'line'
  // A day below zero hangs from a zero line the chart marks; the axis line at the foot of the scale is then left out.
  const below = [...props.current, ...(props.previous ?? [])].some((v) => (v ?? 0) < 0)
  return {
    chart: {
      type: kind.value,
      toolbar: { show: false },
      zoom: { enabled: false },
      // Bars grow to their new size when the figure changes, unless the person asked for less motion.
      animations: stillness.value
        ? { enabled: false }
        : { enabled: true, easing: 'easeout', speed: 220, animateGradually: { enabled: false }, dynamicAnimation: { enabled: true, speed: 220 } },
      fontFamily: 'inherit',
      parentHeightOffset: 0,
      // Asked at the click, not when the chart is made: the chart keeps its first handlers when its options change.
      events: {
        click: (event: MouseEvent, chart: Drawn) => {
          const i = props.pickable ? dayAt(event, chart) : -1
          if (i >= 0) emit('pick', i)
        },
      },
    },
    colors: [GREEN, GREY],
    stroke: mixed ? { width: [0, 2], curve: 'straight', lineCap: 'round', dashArray: [0, 5] } : { width: 0 },
    fill: mixed ? { type: ['solid', 'solid'], opacity: [1, 1] } : { type: 'solid', opacity: 1 },
    dataLabels: { enabled: false },
    markers: { size: 0, strokeColors: '#ffffff', strokeWidth: 2, hover: { size: 5 } },
    grid: { borderColor: '#e2e8f0', strokeDashArray: 0, xaxis: { lines: { show: false } }, padding: { left: 4, right: 12 } },
    // Given every time, empty or not: the library merges new options into the old ones, so a line left out would stay.
    annotations: { position: 'back', yaxis: below ? [{ y: 0, borderColor: '#cbd5e1', strokeDashArray: 0 }] : [] },
    // Thin columns, whatever the number of days: the rest is air.
    plotOptions: { bar: { columnWidth: `${Math.min(60, Math.max(4, n * 3.75))}%`, borderRadius: 4, borderRadiusApplication: 'end' } },
    xaxis: {
      categories: props.labels,
      // Each day has a slot of its own, with its column in the middle. Left to itself the library puts the first and
      // the last day of a line chart on the plot's edges, where half of each column is cut off and cannot be pointed at.
      tickPlacement: 'between',
      tickAmount: n > 8 ? 7 : undefined,
      labels: { rotate: 0, hideOverlappingLabels: true, style: { colors: '#64748b', fontSize: '12px' } },
      axisBorder: { show: !below, color: '#cbd5e1' },
      axisTicks: { show: false },
      crosshairs: { stroke: { color: '#94a3b8', width: 1, dashArray: 0 } },
      tooltip: { enabled: false },
    },
    yaxis: {
      // From zero, unless a day is below it: a day that lost money hangs under the line.
      min: below ? undefined : 0,
      forceNiceScale: true,
      tickAmount: 4,
      labels: { formatter: (v: number) => props.axis(v), style: { colors: '#64748b', fontSize: '12px' } },
    },
    legend: {
      show: mixed,
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '13px',
      labels: { colors: '#334155' },
      itemMargin: { horizontal: 12, vertical: 4 },
    },
    tooltip: {
      shared: true,
      intersect: false,
      x: { formatter: (_: unknown, o: { dataPointIndex: number }) => props.titles[o.dataPointIndex] ?? '' },
      y: {
        formatter: (v: number | null | undefined, o: { seriesIndex: number; dataPointIndex: number }) => {
          const said = v === null || v === undefined ? '—' : props.format(v)
          return o.seriesIndex === 1 && props.previousTitles?.[o.dataPointIndex] ? `${said} (${props.previousTitles[o.dataPointIndex]})` : said
        },
      },
    },
    states: { hover: { filter: { type: 'darken', value: 0.9 } } },
    // A phone has room for fewer labels under the chart.
    responsive: n > 4 ? [{ breakpoint: 640, options: { xaxis: { tickAmount: 3 } } }] : [],
  }
})

const series = computed(() =>
  props.previous
    ? [
        { name: props.name, type: 'column', data: props.current },
        { name: 'The days before', type: 'line', data: props.previous },
      ]
    : [{ name: props.name, data: props.current }],
)
</script>

<template>
  <ClientOnly>
    <!-- A box of the chart's own, so the chart follows its width and not the height of the card around it. The key
         gives each kind of chart an element of its own: one thrown away cannot draw itself over the next. -->
    <div :class="['daily-chart', pickable ? 'daily-chart-pickable' : '']">
      <apexchart :key="kind" :type="kind" :height="height" :options="options" :series="series" />
    </div>
    <template #fallback>
      <div :style="{ height: `${height}px` }" />
    </template>
  </ClientOnly>
</template>

<style scoped>
.daily-chart-pickable :deep(.apexcharts-inner) {
  cursor: pointer;
}
/* The day labels sit inside that group, but a press on them opens nothing. */
.daily-chart-pickable :deep(.apexcharts-xaxis) {
  cursor: default;
}
/* The tooltip in the look of the page's cards, without the library's grey title bar. */
.daily-chart :deep(.apexcharts-tooltip.apexcharts-theme-light) {
  border: 0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.08), 0 12px 28px -12px rgba(15, 23, 42, 0.35);
}
.daily-chart :deep(.apexcharts-tooltip.apexcharts-theme-light .apexcharts-tooltip-title) {
  margin-bottom: 0;
  border-bottom: 0;
  background: transparent;
  font-weight: 600;
}
</style>
