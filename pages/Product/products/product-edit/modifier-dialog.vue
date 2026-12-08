<script setup lang="ts">
import { Check, Search } from 'lucide-vue-next'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMenu } from '@/composables/useMenu'
import { useUsers } from '@/composables/useUsers'
import type { ModifierGroup } from '@/types/menu'

// Tick the groups of choices a customer gets with one product. Nothing is stored here: the product page gets the
// ticked groups and stores them with its own Save.
const props = defineProps<{
  modelValue: boolean
  selectedModifiers?: ModifierGroup[]
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'selectedModifiers', modifiers: ModifierGroup[]): void
}>()

const { me, getMe } = useUsers()
const { getModifierList } = useMenu()

const groups = ref<ModifierGroup[]>([])
// A copy, so that Cancel leaves the product's own list as it was.
const picked = ref<ModifierGroup[]>(JSON.parse(JSON.stringify(props.selectedModifiers ?? [])))
const loading = ref(true)
const failed = ref(false)
const search = ref('')

const load = async () => {
  loading.value = true
  failed.value = false
  try {
    await getMe()
    const res: any = await getModifierList(me.value?.business_id as string)
    groups.value = [...(res?.data ?? [])].sort((a: ModifierGroup, b: ModifierGroup) => a.name.localeCompare(b.name))
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

const optionNames = (group: ModifierGroup) => (group.modifier_options ?? []).map((option) => option.name).join(', ')
const shown = computed(() => {
  const wanted = search.value.trim().toLowerCase()
  if (!wanted) return groups.value
  return groups.value.filter((group) => `${group.name} ${optionNames(group)}`.toLowerCase().includes(wanted))
})
const isPicked = (group: ModifierGroup) => picked.value.some((other) => other.id === group.id)
const toggle = (group: ModifierGroup) => {
  picked.value = isPicked(group)
    ? picked.value.filter((other) => other.id !== group.id)
    // A group that is new to the product lets the customer pick one, until that is changed on the product page.
    : [...picked.value, { ...JSON.parse(JSON.stringify(group)), max_selection: group.max_selection || 1 }]
}
const close = () => emit('update:modelValue', false)
const done = () => {
  emit('selectedModifiers', picked.value)
  close()
}
</script>

<template>
  <Dialog :open="props.modelValue" @update:open="emit('update:modelValue', $event)">
    <DialogContent class="gap-4 sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="text-xl font-bold text-slate-900">Choices and add-ons</DialogTitle>
        <DialogDescription class="text-[15px] text-slate-600">
          Tick what a customer picks with this item. Then press Done, and Save on the product page.
        </DialogDescription>
      </DialogHeader>

      <div v-if="groups.length > 8" class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          aria-label="Search choices"
          placeholder="Search"
          class="block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
        />
      </div>

      <p v-if="loading" class="py-8 text-center text-sm text-slate-600">Loading...</p>
      <div v-else-if="failed" class="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        <span class="min-w-0 flex-1">The list could not be loaded.</span>
        <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
      </div>
      <p v-else-if="!groups.length" class="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-600">
        There is nothing to tick yet. Make a group under Choices &amp; Add-ons first.
      </p>
      <p v-else-if="!shown.length" class="py-6 text-center text-sm text-slate-600">Nothing matches "{{ search.trim() }}".</p>
      <ul v-else class="-mx-1 grid max-h-[55vh] grid-cols-1 gap-2 overflow-y-auto px-1 py-1 sm:grid-cols-2">
        <li v-for="group in shown" :key="group.id">
          <label
            class="flex h-full min-h-[56px] cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors duration-150 focus-within:ring-2 focus-within:ring-emerald-600 motion-reduce:transition-none"
            :class="isPicked(group) ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white hover:border-slate-400'"
          >
            <input type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" :checked="isPicked(group)" @change="toggle(group)" />
            <span class="min-w-0">
              <span class="block text-[15px] font-semibold text-slate-900">{{ group.name }}</span>
              <span class="block text-sm text-slate-600">{{ optionNames(group) || 'Nothing to pick from yet' }}</span>
            </span>
          </label>
        </li>
      </ul>

      <DialogFooter class="flex-row items-center justify-between gap-2 sm:justify-between">
        <p class="text-sm font-medium text-slate-700" role="status">{{ picked.length }} ticked</p>
        <div class="flex gap-2">
          <button type="button" class="btn-outline" @click="close">Cancel</button>
          <button type="button" class="btn-primary" @click="done">
            <Check class="h-4 w-4" aria-hidden="true" />
            Done
          </button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
