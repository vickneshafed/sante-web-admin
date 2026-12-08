<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/components/ui/toast/use-toast'
import type { AppPatchRow, AppUpdatePlatform, AppUpdatePolicy, AppVersionReport } from '@/types/app_update'

const { getAppUpdatePolicy, getAppVersions, saveAppUpdatePolicy } = useAppUpdatePolicy()
const { toast } = useToast()
const profile = useMyProfileStore()

const PLATFORMS: { key: AppUpdatePlatform; name: string; store: string }[] = [
  { key: 'android', name: 'Android', store: 'Google Play' },
  { key: 'ios', name: 'iPhone and iPad', store: 'App Store' },
]
const nameOf = (platform: AppUpdatePlatform) => PLATFORMS.find((p) => p.key === platform)?.name ?? platform

const policy = ref<AppUpdatePolicy | null>(null)
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)

// The versions members are on. It loads on its own, so a slow store lookup never holds up the switches.
const report = ref<AppVersionReport | null>(null)
const reportLoading = ref(true)
const reportError = ref('')

// Turning a switch on asks first, because it stops customers on older versions from using the app. Turning it off
// is the way out, so it does not ask.
const confirmOpen = ref(false)
const confirmPlatform = ref<AppUpdatePlatform>('android')

// The menu shows this page to whoever may read it. Changing it needs the update permission.
const canChange = computed(() => {
  try {
    return profile.checkPermission('update_app_version')
  } catch {
    return false // the profile has not loaded yet
  }
})

const errorText = (e: unknown) => {
  const err = e as { data?: { message?: string }; message?: string }
  return err?.data?.message || err?.message || 'Something went wrong.'
}

const load = async () => {
  loading.value = true
  try {
    policy.value = await getAppUpdatePolicy()
    loadError.value = ''
  } catch (e) {
    loadError.value = errorText(e)
  } finally {
    loading.value = false
  }
}
const loadReport = async () => {
  reportLoading.value = true
  try {
    report.value = await getAppVersions()
    reportError.value = ''
  } catch (e) {
    reportError.value = errorText(e)
  } finally {
    reportLoading.value = false
  }
}
onMounted(() => {
  load()
  loadReport()
})

const isOn = (platform: AppUpdatePlatform) => !!(platform === 'android' ? policy.value?.force_update_android : policy.value?.force_update_ios)
const changedAt = (platform: AppUpdatePlatform) =>
  (platform === 'android' ? policy.value?.changed_at_android : policy.value?.changed_at_ios) ?? null

const when = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const day = (iso: string) => dayFormat.format(new Date(iso))
const count = (n: number) => n.toLocaleString('en-GB')
// Under one percent is shown as "<1%", so a few members on an old version do not read as none.
const share = (n: number, of: number) => {
  if (!of || !n) return '0%'
  const percent = (n / of) * 100
  return percent < 1 ? '<1%' : `${Math.round(percent)}%`
}

// A patch is a quick fix sent to the app without a new store version. 0 is the app as it came from the store.
const patchName = (p: AppPatchRow) => (p.patch === null ? 'Patch not reported' : p.patch === 0 ? 'No patch' : `Patch ${p.patch}`)
// Where its members are. Shorebird numbers patches across both platforms, so a patch is usually on one of them.
const patchWhere = (p: AppPatchRow) =>
  [p.android ? `${count(p.android)} on Android` : '', p.ios ? `${count(p.ios)} on iOS` : ''].filter(Boolean).join(', ')

const platformCount = (platform: AppUpdatePlatform) => (platform === 'android' ? report.value?.android : report.value?.ios) ?? { members: 0, on_newest: 0 }

// What each store says. Only Apple can be asked for the live version, so Google Play only gets a link.
const storeNote = (platform: AppUpdatePlatform): { text: string; href?: string; linkText?: string } => {
  const r = report.value
  if (!r) return { text: '' }
  if (platform === 'android') return { text: 'Google does not let us read the live version.', href: r.play_url, linkText: 'Open Google Play' }
  const s = r.app_store
  if (s.status === 'live') {
    const released = s.released_at ? `, live since ${day(s.released_at)}` : ''
    return { text: `App Store: ${s.version || 'listed'}${released}.`, href: s.url || undefined, linkText: 'Open the App Store' }
  }
  if (s.status === 'not_listed') return { text: 'The App Store does not list the app in Malaysia.' }
  return { text: 'Could not check the App Store just now.' }
}

const save = async (platform: AppUpdatePlatform, forceUpdate: boolean) => {
  saving.value = true
  try {
    policy.value = await saveAppUpdatePolicy(platform, forceUpdate)
    toast({ title: `Force update is ${forceUpdate ? 'on' : 'off'} for ${nameOf(platform)}` })
  } catch (e) {
    toast({ title: 'Could not save', description: errorText(e), variant: 'destructive' })
  } finally {
    saving.value = false
  }
}

const change = (platform: AppUpdatePlatform, wanted: boolean) => {
  if (!wanted) return save(platform, false)
  confirmPlatform.value = platform
  confirmOpen.value = true
}

const confirmOn = () => {
  confirmOpen.value = false
  save(confirmPlatform.value, true)
}
</script>

<template>
  <div class="min-h-full w-full p-4 pb-16 sm:p-6 lg:p-8">
    <PageHeader />

    <p v-if="loadError" role="alert" class="mt-5 max-w-4xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      Could not load this setting: {{ loadError }}
      <button type="button" class="underline" @click="load">Try again</button>
    </p>

    <div class="mt-6 grid max-w-4xl gap-4 sm:grid-cols-2">
      <template v-if="loading && !policy">
        <Skeleton v-for="n in 2" :key="n" class="h-40 rounded-2xl" />
      </template>
      <template v-else-if="policy">
        <section
          v-for="p in PLATFORMS"
          :key="p.key"
          :aria-labelledby="`force-update-${p.key}`"
          class="rounded-2xl border bg-white p-5 shadow-sm"
          :class="isOn(p.key) ? 'border-emerald-300' : 'border-slate-200'"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 :id="`force-update-${p.key}`" class="text-base font-semibold text-slate-900">{{ p.name }}</h2>
              <p class="text-sm text-slate-500">{{ p.store }}</p>
            </div>
            <label class="flex shrink-0 items-center gap-2 text-sm font-medium text-slate-700" :class="canChange ? 'cursor-pointer' : 'cursor-not-allowed'">
              <Switch
                :checked="isOn(p.key)"
                :disabled="!canChange || saving"
                :aria-label="`Force update on ${p.name}`"
                @update:checked="(wanted: boolean) => change(p.key, wanted)"
              />
              <span class="w-7">{{ isOn(p.key) ? 'On' : 'Off' }}</span>
            </label>
          </div>
          <p class="mt-4 text-sm leading-6" :class="isOn(p.key) ? 'text-slate-900' : 'text-slate-600'">
            {{
              isOn(p.key)
                ? 'Customers on an older version must update before they can use the app.'
                : 'Customers on an older version see the update message and can close it.'
            }}
          </p>
          <p class="mt-3 text-xs text-slate-400">
            {{ changedAt(p.key) ? `Last changed ${when.format(new Date(changedAt(p.key)!))}` : 'Never changed. It is on by default.' }}
          </p>
          <div v-if="report" class="mt-4 border-t border-slate-100 pt-4 text-sm">
            <p v-if="report.newest && platformCount(p.key).members > 0" class="text-slate-700">
              On the newest version ({{ report.newest }}):
              <span class="font-semibold tabular-nums text-slate-900">
                {{ count(platformCount(p.key).on_newest) }} of {{ count(platformCount(p.key).members) }}
              </span>
              members
            </p>
            <p v-else class="text-slate-500">No members on this platform have reported a version yet.</p>
            <p class="mt-1 text-xs text-slate-500">
              {{ storeNote(p.key).text }}
              <a
                v-if="storeNote(p.key).href"
                :href="storeNote(p.key).href"
                target="_blank"
                rel="noopener noreferrer"
                class="underline hover:text-slate-700"
              >
                {{ storeNote(p.key).linkText }}
              </a>
            </p>
          </div>
        </section>
      </template>
    </div>

    <p v-if="policy && !canChange" class="mt-4 max-w-4xl text-sm text-slate-500">You can see this setting, but your role cannot change it.</p>

    <section class="mt-8 max-w-4xl" aria-labelledby="versions-in-use">
      <h2 id="versions-in-use" class="text-base font-semibold text-slate-900">Versions in use</h2>
      <p class="text-sm text-slate-500">How many members are on each version of the app.</p>

      <p v-if="reportError" role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        Could not load the versions in use: {{ reportError }}
        <button type="button" class="underline" @click="loadReport">Try again</button>
      </p>

      <div v-if="reportLoading && !report" class="mt-4 grid gap-3 sm:grid-cols-3">
        <Skeleton v-for="n in 3" :key="n" class="h-28 rounded-2xl" />
      </div>

      <template v-else-if="report">
        <dl class="mt-4 grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <dt class="text-sm font-medium text-slate-600">Signed in to the app</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{{ count(report.signed_in.total) }}</dd>
            <dd class="mt-1 text-xs leading-5 text-slate-500">
              {{ count(report.signed_in.ios) }} on iOS, {{ count(report.signed_in.android) }} on Android, {{ count(report.signed_in.unknown) }} not
              known yet
            </dd>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <dt class="text-sm font-medium text-slate-600">On the newest version</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {{ count(report.on_newest) }}
              <span class="text-base font-normal text-slate-500">of {{ count(report.members) }}</span>
            </dd>
            <dd class="mt-1 text-xs leading-5 text-slate-500">
              {{ report.members ? `${share(report.on_newest, report.members)} of the members we have seen` : 'No members have reported yet' }}
            </dd>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <dt class="text-sm font-medium text-slate-600">Updated this week</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{{ count(report.updated_this_week) }}</dd>
            <dd class="mt-1 text-xs leading-5 text-slate-500">Moved up to a newer version</dd>
          </div>
        </dl>
        <p class="mt-2 text-xs text-slate-500">
          Members who opened the app in the last {{ report.active_days }} days, each counted once on each platform.
        </p>

        <p
          v-if="report.members === 0"
          class="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm leading-6 text-slate-600"
        >
          No member has reported a version yet. A member shows up here after opening a version of the app that reports it, and the counts
          grow as members update.
        </p>

        <div v-if="report.versions.length" class="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow class="hover:bg-transparent">
                <TableHead>Version</TableHead>
                <TableHead class="text-right">Android</TableHead>
                <TableHead class="text-right">iOS</TableHead>
                <TableHead class="text-right">Members</TableHead>
                <TableHead class="text-right">Share</TableHead>
                <TableHead>First seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="v in report.versions" :key="v.version">
                <TableCell class="min-w-36 font-medium text-slate-900">
                  {{ v.version }}
                  <Badge v-if="v.newest" variant="secondary" class="ml-2 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Newest</Badge>
                  <ul v-if="v.patches?.length" class="mt-1 space-y-0.5 text-xs font-normal text-slate-500">
                    <li v-for="p in v.patches" :key="p.patch ?? 'not-reported'"><span class="font-medium text-slate-700">{{ patchName(p) }}</span>: {{ patchWhere(p) }}</li>
                  </ul>
                </TableCell>
                <TableCell class="text-right tabular-nums">{{ count(v.android) }}</TableCell>
                <TableCell class="text-right tabular-nums">{{ count(v.ios) }}</TableCell>
                <TableCell class="text-right font-medium tabular-nums">{{ count(v.members) }}</TableCell>
                <TableCell class="text-right tabular-nums">{{ share(v.members, report.members) }}</TableCell>
                <TableCell class="whitespace-nowrap text-slate-600">{{ v.first_seen ? day(v.first_seen) : 'Not seen yet' }}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <p v-if="report.versions.some((v) => v.patches?.length)" class="mt-2 text-xs leading-5 text-slate-500">
          A patch is a quick fix sent to the app without a new store version. “Patch not reported” is an app that does not say which patch it runs.
        </p>
      </template>
    </section>

    <div class="mt-6 max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
      <h2 class="flex items-center gap-2 font-semibold">
        <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
        When to turn it off
      </h2>
      <ul class="mt-2 list-disc space-y-1.5 pl-5 leading-6">
        <li>
          During a staged rollout on Google Play, or a phased release on the App Store, some customers are sent to the store before they can
          update. Turn force update off for that time, and on again when the release has reached everyone.
        </li>
        <li>It only reaches customers whose app already has this update message. Older app versions keep the message they have.</li>
        <li>A customer who has the app open gets the message closed within about a minute of you turning it off.</li>
      </ul>
    </div>

    <AlertDialog v-model:open="confirmOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Turn on force update for {{ nameOf(confirmPlatform) }}?</AlertDialogTitle>
          <AlertDialogDescription>
            Customers on an older version will not be able to use the app until they update. Make sure the new version is live in the store for
            everyone first.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction @click="confirmOn">Turn on</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
