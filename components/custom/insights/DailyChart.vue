<script setup lang="ts">
// A figure over time: a line with a light wash for these days, a grey line for the days before (the same number of
// days, laid over them), or columns. One axis. The tooltip names the day of each line and gives both values.
const props = withDefaults(
  defineProps<{
    type: 'area' | 'bar'
    /** Under each point on the axis, such as "1 Dec". */
    labels: string[]
    /** At the top of the tooltip, such as "Tue, 1 Dec 2026". */
    titles: string[]
    current: number[]
    previous?: number[]
    /** The day of each earlier point, for its line in the tooltip. */
    previousTitles?: string[]
    name: string
    previousName?: string
    format: (v: number) => string
    axis: (v: number) => string
    height?: number
  }>(),
  { previous: undefined, previousTitles: undefined, previousName: 'The days before', height: 260 },
)

const GREEN = '#00A859' // Santé green: these days
const GREY = '#64748b' // slate 500: the days before, the context

const options = computed(() => {
  const n = props.current.length
  const bar = props.type === 'bar'
  return {
    chart: {
      type: bar ? 'bar' : 'line',
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: false },
      fontFamily: 'inherit',
      parentHeightOffset: 0,
    },
    colors: [GREEN, GREY],
    stroke: bar ? { width: 0 } : { width: [2, 2], curve: 'straight', lineCap: 'round' },
    fill: bar ? { type: 'solid', opacity: 1 } : { type: ['solid', 'solid'], opacity: [0.1, 1] },
    dataLabels: { enabled: false },
    markers: { size: 0, strokeColors: '#ffffff', strokeWidth: 2, hover: { size: 5 } },
    grid: { borderColor: '#e2e8f0', strokeDashArray: 0, xaxis: { lines: { show: false } }, padding: { left: 4, right: 12 } },
    // Columns stay 24px or thinner, whatever the number of days: thin marks, the rest is air.
    plotOptions: { bar: { columnWidth: `${Math.min(60, Math.max(4, n * 3.75))}%`, borderRadius: 4, borderRadiusApplication: 'end' } },
    xaxis: {
      categories: props.labels,
      tickAmount: n > 8 ? 7 : undefined,
      labels: { rotate: 0, hideOverlappingLabels: true, style: { colors: '#64748b', fontSize: '12px' } },
      axisBorder: { show: true, color: '#cbd5e1' },
      axisTicks: { show: false },
      crosshairs: { stroke: { color: '#94a3b8', width: 1, dashArray: 0 } },
      tooltip: { enabled: false },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      tickAmount: 4,
      labels: { formatter: (v: number) => props.axis(v), style: { colors: '#64748b', fontSize: '12px' } },
    },
    legend: {
      show: !!props.previous && !bar,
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
        formatter: (v: number, o: { seriesIndex: number; dataPointIndex: number }) =>
          o.seriesIndex === 1 && props.previousTitles?.[o.dataPointIndex]
            ? `${props.format(v)} (${props.previousTitles[o.dataPointIndex]})`
            : props.format(v),
      },
    },
    states: { hover: { filter: { type: 'darken', value: 0.9 } } },
    // A phone has room for fewer labels under the chart.
    responsive: n > 4 ? [{ breakpoint: 640, options: { xaxis: { tickAmount: 3 } } }] : [],
  }
})

const series = computed(() =>
  props.type === 'bar'
    ? [{ name: props.name, data: props.current }]
    : [
        { name: props.name, type: 'area', data: props.current },
        ...(props.previous ? [{ name: props.previousName, type: 'line', data: props.previous }] : []),
      ],
)
</script>

<template>
  <ClientOnly>
    <apexchart :type="type === 'bar' ? 'bar' : 'line'" :height="height" :options="options" :series="series" />
    <template #fallback>
      <div :style="{ height: `${height}px` }" />
    </template>
  </ClientOnly>
</template>
