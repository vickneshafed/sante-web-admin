<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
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
import type { AppUpdatePlatform, AppUpdatePolicy } from '@/types/app_update'

const { getAppUpdatePolicy, saveAppUpdatePolicy } = useAppUpdatePolicy()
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
onMounted(load)

const isOn = (platform: AppUpdatePlatform) => !!(platform === 'android' ? policy.value?.force_update_android : policy.value?.force_update_ios)
const changedAt = (platform: AppUpdatePlatform) =>
  (platform === 'android' ? policy.value?.changed_at_android : policy.value?.changed_at_ios) ?? null

const when = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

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
        </section>
      </template>
    </div>

    <p v-if="policy && !canChange" class="mt-4 max-w-4xl text-sm text-slate-500">You can see this setting, but your role cannot change it.</p>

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
