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

  /** The view as the address keeps it. */
  const query = computed(() => ({
    ...(range.value !== '30d' && { range: range.value }),
    ...(range.value === 'custom' && { from: customFrom.value, to: customTo.value }),
    ...(outletId.value && { outlet: outletId.value }),
    ...Object.fromEntries(Object.entries(extra()).filter(([, v]) => v)),
  }))
  /**
   * The view last written to the address, starting with the address the page opened on. A link to another page that
   * reads it the same way uses this: days that were refused are not in it.
   */
  const kept = ref({ ...route.query } as Record<string, string>)
  const remember = () => {
    kept.value = query.value as Record<string, string>
    return router.replace({ path: route.path, query: kept.value })
  }
  // The page's own link in the menu, or the logo, asks for this page with nothing in the address. The view on screen
  // stays in it instead: the press changes nothing and adds no step to Back, and a reload shows the same.
  const said = (q: object) => new URLSearchParams(q as Record<string, string>).toString()
  onBeforeRouteUpdate((to, from) => {
    if (to.name === from.name && said(to.query) !== said(kept.value)) return { path: to.path, query: kept.value, hash: to.hash }
  })

  return { asked, today, range, customFrom, customTo, outletId, days, rangeProblem, pickCustom, kept, remember }
}
