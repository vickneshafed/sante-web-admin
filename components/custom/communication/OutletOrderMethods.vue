<script setup lang="ts">
import type { OrderMethods, OrderMethodState, OutletOrderMethods } from '@/types/communication'
import { useToast } from '~/components/ui/toast/use-toast'

const props = defineProps<{ businessId: string }>()

const { getOutletOrderMethods, setOutletOrderMethods } = useCommunication()
const { toast } = useToast()

type Way = keyof OrderMethods

const WAYS: { key: Way; label: string }[] = [
  { key: 'dine_in', label: 'Dine-in' },
  { key: 'take_away', label: 'Takeaway' },
  { key: 'drive_thru', label: 'Drive-thru' },
  { key: 'delivery', label: 'Delivery' },
]

const STATES: { key: OrderMethodState; label: string; chosen: string }[] = [
  { key: 'on', label: 'On', chosen: 'bg-emerald-700 text-white shadow-sm' },
  { key: 'soon', label: 'Coming soon', chosen: 'bg-amber-100 text-amber-900 shadow-sm ring-1 ring-inset ring-amber-300' },
  { key: 'off', label: 'Off', chosen: 'bg-slate-700 text-white shadow-sm' },
]

const outlets = ref<OutletOrderMethods[]>([])
const loading = ref(false)
const failed = ref(false)

async function load() {
  if (!props.businessId) return
  loading.value = true
  failed.value = false
  try {
    outlets.value = await getOutletOrderMethods(props.businessId)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => props.businessId, load, { immediate: true })

// The app cannot take delivery orders yet, so the server refuses delivery "on".
const blocked = (way: Way, state: OrderMethodState) => way === 'delivery' && state === 'on'

// One save at a time per outlet, each sending what the page shows by then, so the last choice is the one kept.
const saves: Record<string, Promise<void>> = {}

function choose(outlet: OutletOrderMethods, way: Way, state: OrderMethodState) {
  const before = outlet.order_methods[way]
  if (before === state) return
  outlet.order_methods[way] = state
  const wayLabel = WAYS.find(w => w.key === way)?.label
  const stateLabel = STATES.find(s => s.key === state)?.label
  saves[outlet.id] = (saves[outlet.id] ?? Promise.resolve())
    .then(() => setOutletOrderMethods(outlet.id, { ...outlet.order_methods }))
    .then(
      () => {
        toast({ title: 'Saved', description: `${outlet.name}: ${wayLabel} is now ${stateLabel}.`, variant: 'success' })
      },
      (error: any) => {
        if (outlet.order_methods[way] === state) outlet.order_methods[way] = before
        toast({ title: 'Not saved', description: error?.data?.message || 'Please try again.', variant: 'destructive' })
      },
    )
}
</script>

<template>
  <section aria-labelledby="om-heading">
    <h2 id="om-heading" class="text-lg font-semibold text-slate-900">At each outlet</h2>
    <p class="mt-1 max-w-3xl text-sm text-slate-600">
      What customers can choose in the app. <strong class="font-semibold text-slate-800">On</strong>: they can order it.
      <strong class="font-semibold text-slate-800">Coming soon</strong>: shown, but not orderable yet.
      <strong class="font-semibold text-slate-800">Off</strong>: not shown. A change is saved at once.
    </p>

    <p v-if="loading" class="mt-4 text-sm text-slate-600" role="status">Loading the outlets…</p>
    <div v-else-if="failed" class="app-card mt-4 flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
      <p class="text-sm text-slate-700">The outlets could not be loaded.</p>
      <button type="button" class="btn-outline" @click="load">Try again</button>
    </div>
    <p v-else-if="!outlets.length" class="mt-4 text-sm text-slate-600">No outlets yet.</p>

    <div v-else class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="outlet in outlets" :key="outlet.id" class="app-card p-4">
        <h3 class="text-base font-semibold text-slate-900">{{ outlet.name }}</h3>
        <fieldset
          v-for="way in WAYS"
          :key="way.key"
          class="mt-3"
          :aria-describedby="way.key === 'delivery' ? `om-${outlet.id}-delivery-note` : undefined"
        >
          <legend class="text-sm font-semibold text-slate-800">{{ way.label }}</legend>
          <div class="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            <label
              v-for="s in STATES"
              :key="s.key"
              class="flex min-h-[44px] items-center justify-center rounded-md px-1 text-center text-sm font-semibold leading-tight transition-colors duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-600 has-[:focus-visible]:ring-offset-1 motion-reduce:transition-none"
              :class="
                outlet.order_methods[way.key] === s.key
                  ? s.chosen
                  : blocked(way.key, s.key)
                    ? 'cursor-not-allowed text-slate-500'
                    : 'cursor-pointer text-slate-700 hover:bg-white'
              "
            >
              <input
                type="radio"
                class="sr-only"
                :name="`om-${outlet.id}-${way.key}`"
                :value="s.key"
                :checked="outlet.order_methods[way.key] === s.key"
                :disabled="blocked(way.key, s.key)"
                @change="choose(outlet, way.key, s.key)"
              />
              {{ s.label }}
            </label>
          </div>
          <p v-if="way.key === 'delivery'" :id="`om-${outlet.id}-delivery-note`" class="mt-1 text-xs text-slate-600">
            The app cannot take delivery orders yet.
          </p>
        </fieldset>
      </div>
    </div>
  </section>
</template>
