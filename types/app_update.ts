export type AppUpdatePlatform = 'android' | 'ios'

/** The two switches that make an update from the store a must in the customer app. Both are on until someone turns one off. */
export interface AppUpdatePolicy {
  force_update_android: boolean
  force_update_ios: boolean
  /** When each switch was last changed. Null while it has never been set, which means it is on. */
  changed_at_android: string | null
  changed_at_ios: string | null
}

/** One patch of a version: how many members run it on each platform. */
export interface AppPatchRow {
  /** The patch number. 0 is the store build as it came, and null is members whose app did not say which patch it runs. */
  patch: number | null
  android: number
  ios: number
  members: number
}

/** One version in the list: how many members are on it on each platform. */
export interface AppVersionRow {
  version: string
  android: number
  ios: number
  members: number
  /** The first time a member was seen on it. Null for a version only the store lists, which nobody is on yet. */
  first_seen: string | null
  newest: boolean
  /** Which patch those members run: the newest patch first, then the store build as it came, then members who did not say. Missing while the server is older than this page. */
  patches?: AppPatchRow[]
}

/** One platform's members, and how many of them are on the newest version. */
export interface AppPlatformCount {
  members: number
  on_newest: number
}

/** Members with a live sign-in. The platform is only known once their app has reported itself. */
export interface AppSignedIn {
  total: number
  android: number
  ios: number
  unknown: number
}

/** `unavailable` means the lookup failed, so nothing is known. */
export type AppStoreStatus = 'live' | 'not_listed' | 'unavailable'

export interface AppStoreListing {
  status: AppStoreStatus
  version: string
  released_at: string | null
  url: string
}

/** The versions members are on, counted from what the customer app reports when it opens. */
export interface AppVersionReport {
  /** The highest version a member is on, or that the App Store lists. Empty when neither is known. */
  newest: string
  /** How far back the counts look: a member who has not opened the app for this long is left out. */
  active_days: number
  /** The members counted. A member on both platforms is counted once for each. */
  members: number
  on_newest: number
  updated_this_week: number
  signed_in: AppSignedIn
  android: AppPlatformCount
  ios: AppPlatformCount
  /** Newest first. */
  versions: AppVersionRow[]
  app_store: AppStoreListing
  play_url: string
}
