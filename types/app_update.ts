export type AppUpdatePlatform = 'android' | 'ios'

/** The two switches that make an update from the store a must in the customer app. Both are on until someone turns one off. */
export interface AppUpdatePolicy {
  force_update_android: boolean
  force_update_ios: boolean
  /** When each switch was last changed. Null while it has never been set, which means it is on. */
  changed_at_android: string | null
  changed_at_ios: string | null
}
