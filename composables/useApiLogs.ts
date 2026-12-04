import type { ApiLogPage, ApiLogQuery, ApiLogSource, ApiLogSummary } from '@/types/api_log'

/** The log screens' two calls. Errors are thrown: the screen shows them with a "Try again". */
export const useApiLogs = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()

  const post = <T>(path: string, body: object) =>
    $fetch<T>(path, { baseURL, method: 'POST', body, headers: { Authorization: `${token.value}` } })

  const listApiLogs = (query: ApiLogQuery) => post<ApiLogPage>('/api/admin/api-logs/list', query)
  const summarizeApiLogs = (source: ApiLogSource) => post<ApiLogSummary>('/api/admin/api-logs/summary', { source })

  return { listApiLogs, summarizeApiLogs }
}
