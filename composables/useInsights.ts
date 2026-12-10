import type { CommandCenter, CommandCenterQuery } from '@/types/insights'

/** The Command Center's one call. It only reads. Errors are thrown: the page shows them with a "Try again". */
export const useInsights = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()

  const getCommandCenter = (query: CommandCenterQuery) =>
    $fetch<CommandCenter>('/api/admin/insights/command-center', {
      baseURL,
      method: 'POST',
      body: query,
      headers: { Authorization: `${token.value}` },
    })

  return { getCommandCenter }
}
