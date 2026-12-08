import type { AppUpdatePlatform, AppUpdatePolicy, AppVersionReport } from '@/types/app_update'

/** The calls of the App Update page. Errors are thrown: the page shows them. */
export const useAppUpdatePolicy = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()
  const headers = () => ({ Authorization: `${token.value}` })

  const getAppUpdatePolicy = () => $fetch<AppUpdatePolicy>('/api/admin/app-update-policy', { baseURL, headers: headers() })

  const getAppVersions = () => $fetch<AppVersionReport>('/api/admin/app-versions', { baseURL, headers: headers() })

  const saveAppUpdatePolicy = (platform: AppUpdatePlatform, forceUpdate: boolean) =>
    $fetch<AppUpdatePolicy>('/api/admin/app-update-policy/save', {
      baseURL,
      method: 'POST',
      headers: headers(),
      body: { platform, force_update: forceUpdate },
    })

  return { getAppUpdatePolicy, getAppVersions, saveAppUpdatePolicy }
}
