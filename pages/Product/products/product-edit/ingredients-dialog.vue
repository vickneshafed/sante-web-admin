<script setup lang="ts">
import { Check, Search } from 'lucide-vue-next'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMenu } from '@/composables/useMenu'
import { useUsers } from '@/composables/useUsers'
import type { Ingredient } from '@/types/menu'

// Tick ingredients, for a product or for one choice of a group. Nothing is stored here: the page that opened it gets
// the ticked ingredients and stores them itself.
const props = defineProps<{
  modelValue: boolean
  selectedIngredients: Ingredient[]
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'selectedIngredients', ingredients: Ingredient[]): void
}>()

const { me, getMe } = useUsers()
const { getAllIngredients } = useMenu()

const ingredients = ref<Ingredient[]>([])
// A copy, so that Cancel leaves the opening page's list as it was.
const picked = ref<Ingredient[]>([...(props.selectedIngredients ?? [])])
const loading = ref(true)
const failed = ref(false)
const search = ref('')

const load = async () => {
  loading.value = true
  failed.value = false
  try {
    await getMe()
    ingredients.value = [...((await getAllIngredients(me.value?.business_id as string)) ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

const shown = computed(() => {
  const wanted = search.value.trim().toLowerCase()
  return wanted ? ingredients.value.filter((ingredient) => ingredient.name.toLowerCase().includes(wanted)) : ingredients.value
})
const isPicked = (ingredient: Ingredient) => picked.value.some((other) => other.id === ingredient.id)
const toggle = (ingredient: Ingredient) => {
  picked.value = isPicked(ingredient) ? picked.value.filter((other) => other.id !== ingredient.id) : [...picked.value, ingredient]
}
const close = () => emit('update:modelValue', false)
const done = () => {
  // How much of each is the opening page's business: it keeps the amount of an ingredient it already had.
  emit('selectedIngredients', picked.value.map((ingredient) => ({ ...ingredient, quantity: 0 })))
  close()
}
</script>

<template>
  <Dialog :open="props.modelValue" @update:open="emit('update:modelValue', $event)">
    <DialogContent class="gap-4 sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="text-xl font-bold text-slate-900">Ingredients</DialogTitle>
        <DialogDescription class="text-[15px] text-slate-600">
          Tick what is used. Then press Done, fill in how much, and save.
        </DialogDescription>
      </DialogHeader>

      <div v-if="ingredients.length > 8" class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          aria-label="Search ingredients"
          placeholder="Search"
          class="block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
        />
      </div>

      <p v-if="loading" class="py-8 text-center text-sm text-slate-600">Loading...</p>
      <div v-else-if="failed" class="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        <span class="min-w-0 flex-1">The ingredients could not be loaded.</span>
        <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
      </div>
      <p v-else-if="!ingredients.length" class="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-600">
        There are no ingredients yet. Add them under Stock first.
      </p>
      <p v-else-if="!shown.length" class="py-6 text-center text-sm text-slate-600">Nothing matches "{{ search.trim() }}".</p>
      <ul v-else class="-mx-1 grid max-h-[55vh] grid-cols-1 gap-2 overflow-y-auto px-1 py-1 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="ingredient in shown" :key="ingredient.id">
          <label
            class="flex h-full min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-150 focus-within:ring-2 focus-within:ring-emerald-600 motion-reduce:transition-none"
            :class="isPicked(ingredient) ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white hover:border-slate-400'"
          >
            <input type="checkbox" class="h-5 w-5 shrink-0 accent-emerald-600" :checked="isPicked(ingredient)" @change="toggle(ingredient)" />
            <span class="min-w-0 text-[15px] font-medium text-slate-900">{{ ingredient.name }}</span>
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
