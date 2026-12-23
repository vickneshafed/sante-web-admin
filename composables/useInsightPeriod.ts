import { MAX_DAYS, RANGES, addDays, daysBetween, isDay, malaysiaToday, rangeDays, type RangeKey } from '~/utils/insights'

/**
 * The days and the outlet an insights page looks at. The address keeps them, so a link or a refresh shows the same
 * view; `extra` adds the page's own choices to it, such as a category.
 */
export const useInsightPeriod = (extra: () => Record<string, string> = () => ({})) => {
  const route = useRoute()
  const router = useRouter()

  const asked = (key: string) => {
    const value = route.query[key]
    return String((Array.isArray(value) ? value[0] : value) ?? '')
  }
  const today = ref(malaysiaToday())
  const askedRange = asked('range') as RangeKey
  const range = ref<RangeKey>(
    RANGES.some((r) => r.key === askedRange) ? askedRange : isDay(asked('from')) && isDay(asked('to')) ? 'custom' : '30d',
  )
  const customFrom = ref(isDay(asked('from')) ? asked('from') : addDays(today.value, -29))
  const customTo = ref(isDay(asked('to')) ? asked('to') : today.value)
  const outletId = ref(asked('outlet'))

  const days = computed(() => (range.value === 'custom' ? { from: customFrom.value, to: customTo.value } : rangeDays(range.value, today.value)))
  const rangeProblem = computed(() => {
    if (range.value !== 'custom') return ''
    if (!isDay(customFrom.value) || !isDay(customTo.value)) return 'Pick a first and a last day.'
    if (customFrom.value > customTo.value) return 'The first day must not be after the last day.'
    if (daysBetween(customFrom.value, customTo.value) > MAX_DAYS) return `Pick at most ${MAX_DAYS} days.`
    return ''
  })
  /** Pick days by hand, starting from the days in view. */
  const pickCustom = () => {
    customFrom.value = days.value.from
    customTo.value = days.value.to
    range.value = 'custom'
  }

  /** The view as the address keeps it: also for a link to another page that reads it the same way. */
  const query = computed(() => ({
    ...(range.value !== '30d' && { range: range.value }),
    ...(range.value === 'custom' && { from: customFrom.value, to: customTo.value }),
    ...(outletId.value && { outlet: outletId.value }),
    ...Object.fromEntries(Object.entries(extra()).filter(([, v]) => v)),
  }))
  const remember = () => router.replace({ path: route.path, query: query.value })

  return { asked, today, range, customFrom, customTo, outletId, days, rangeProblem, pickCustom, query, remember }
}
