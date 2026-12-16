import type { Option } from '@/types/common'
import type { Push, PushAudienceQuery, PushDraft, PushList, PushReach } from '@/types/push'

/** The Push Notifications page's calls. Errors are thrown: the page shows them. */
export const usePush = () => {
  const baseURL = useRuntimeConfig().public.apiUrl
  const { token } = useAuth()
  const post = <T>(path: string, body: object) =>
    $fetch<T>(path, { baseURL, method: 'POST', body, headers: { Authorization: `${token.value}` } })

  const getPushes = (businessId: string) => post<PushList>('/api/admin/push/list', { business_id: businessId || undefined })
  const getPushReach = (query: PushAudienceQuery) => post<PushReach>('/api/admin/push/reach', query)
  const createPush = (draft: PushDraft) => post<Push>('/api/admin/push/create', draft)
  const stopPush = (businessId: string, id: string) => post<Push>('/api/admin/push/stop', { business_id: businessId || undefined, id })

  /** Stores a picture and gives back its address, for a draft's image_url. */
  const uploadPushPicture = async (businessId: string, file: File) => {
    const form = new FormData()
    if (businessId) form.append('business_id', businessId)
    form.append('file', file)
    const { url } = await $fetch<{ url: string }>('/api/admin/push/upload', {
      baseURL,
      method: 'POST',
      body: form,
      headers: { Authorization: `${token.value}` },
    })
    return url
  }

  return { getPushes, getPushReach, createPush, stopPush, uploadPushPicture }
}

/**
 * The business the push pages work for. Staff of a business have their own; a Santé admin is in none, so the page
 * offers the businesses to pick from (and picks for them when there is only one). The list and the form share it.
 */
export const usePushBusiness = () => {
  const businesses = useState<Option[]>('push-businesses', () => [])
  const businessId = useState('push-business', () => '')

  const loadBusinesses = async () => {
    if (businesses.value.length) return
    businesses.value = await useBusinesses().getBusinessesOptions()
    const own = useMyProfileStore().myProfile?.business_id
    businessId.value = businesses.value.find((b) => b.id === own)?.id ?? businesses.value[0]?.id ?? ''
  }
  const businessName = computed(() => businesses.value.find((b) => b.id === businessId.value)?.name ?? '')

  return { businesses, businessId, businessName, loadBusinesses }
}
