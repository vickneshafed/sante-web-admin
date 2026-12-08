<script setup lang="ts">
import { Pencil, Plus, Search, SlidersHorizontal } from 'lucide-vue-next'
import PageHeader from '~/components/custom/shell/PageHeader.vue'
import { useMenu } from '@/composables/useMenu'
import { useModifierStore } from '@/stores/ModifierStore'
import type { ModifierGroup } from '@/types/menu'

const { me, getMe, checkPermission } = useUsers()
const { getModifierList } = useMenu()
const modifierStore = useModifierStore()
const router = useRouter()

const groups = ref<ModifierGroup[]>([])
const loading = ref(true)
const loadError = ref('')
const search = ref('')
const canEdit = computed(() => !!checkPermission('create_product'))

// The search looks at the group's name and at the names of its options.
const shown = computed(() => {
  const wanted = search.value.trim().toLowerCase()
  if (!wanted) return groups.value
  return groups.value.filter((group) =>
    group.name.toLowerCase().includes(wanted) || (group.modifier_options ?? []).some((option) => option.name.toLowerCase().includes(wanted)))
})

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const res: any = await getModifierList((me.value?.business_id as string) || '')
    groups.value = [...(res?.data ?? [])].sort((a: ModifierGroup, b: ModifierGroup) => a.name.localeCompare(b.name))
  } catch (error: any) {
    groups.value = []
    loadError.value = error?.data?.message || error?.message || 'The modifier groups could not be loaded.'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await getMe()
  await load()
})

// The pages for one group read it from the store.
const open = (group: ModifierGroup, edit = false) => {
  modifierStore.setCurrentModifier(group)
  router.push(edit
    ? { path: '/product/products/modifier-edit', query: { id: group.id, name: group.name, input_type: group.input_type } }
    : { path: '/product/products/modifier-details', query: { id: group.id } })
}

const pill = 'inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700'
</script>

<template>
  <div class="flex min-h-full w-full flex-col gap-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Modifiers" subtitle="The choices customers make on an item, such as a size, a drink or add-ons.">
      <NuxtLink
        v-if="canEdit"
        to="/product/products/modifier-creation"
        class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-medium text-white shadow-sm hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />
        Add modifier group
      </NuxtLink>
    </PageHeader>

    <div class="flex flex-wrap items-center gap-3">
      <div class="relative w-full min-w-0 sm:w-72">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          aria-label="Search modifier groups and options"
          placeholder="Search groups or options"
          class="h-[38px] w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>
      <p class="text-sm text-slate-600">
        <span class="font-semibold tabular-nums text-slate-900">{{ shown.length }}</span>
        {{ shown.length === 1 ? 'group' : 'groups' }}
      </p>
    </div>

    <div v-if="loadError" class="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <span class="min-w-0 flex-1">{{ loadError }}</span>
      <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
    </div>
    <div v-else-if="loading" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      Loading modifier groups...
    </div>
    <div v-else-if="!shown.length" class="rounded-xl border border-slate-200 bg-white p-10 text-center">
      <SlidersHorizontal class="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
      <h2 class="mt-2 text-base font-semibold text-slate-900">{{ search.trim() ? 'No groups match' : 'No modifier groups yet' }}</h2>
      <p class="mt-1 text-sm text-slate-500">
        {{ search.trim() ? 'Try another word, or clear the search.' : 'Groups arrive from the POS menu sync, or add one here.' }}
      </p>
    </div>

    <div v-else class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-100 text-left text-sm font-medium text-slate-600">
              <th scope="col" class="min-w-[14rem] px-4 py-3">Group</th>
              <th scope="col" class="min-w-[18rem] px-3 py-3">Options</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3">Customer picks</th>
              <th scope="col" class="w-16 px-3 py-3"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="group in shown" :key="group.id" class="border-b border-slate-100 align-middle last:border-b-0 hover:bg-slate-50/70">
              <td class="px-4 py-3">
                <button
                  type="button"
                  class="rounded text-left font-medium text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  @click="open(group)"
                >
                  {{ group.name }}
                </button>
                <p v-if="group.external_id" class="text-xs text-slate-500">POS code {{ group.external_id }}</p>
              </td>
              <td class="px-3 py-3">
                <div v-if="group.modifier_options?.length" class="flex max-w-xl flex-wrap items-center gap-1">
                  <span v-for="option in group.modifier_options.slice(0, 5)" :key="option.id" :class="pill">{{ option.name }}</span>
                  <span
                    v-if="group.modifier_options.length > 5"
                    :class="[pill, 'bg-slate-50 text-slate-600']"
                    :title="group.modifier_options.slice(5).map((option) => option.name).join(', ')"
                  >+{{ group.modifier_options.length - 5 }}</span>
                </div>
                <span v-else class="text-xs font-medium text-amber-700">No options: customers cannot choose anything</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-700">{{ group.input_type === 'checkbox' ? 'Several' : 'One' }}</td>
              <td class="px-3 py-3">
                <button
                  v-if="canEdit"
                  type="button"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  :aria-label="`Edit ${group.name}`"
                  title="Edit"
                  @click="open(group, true)"
                >
                  <Pencil class="h-4 w-4" aria-hidden="true" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
