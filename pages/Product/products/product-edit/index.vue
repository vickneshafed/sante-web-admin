<script setup lang="ts">
import { onBeforeRouteLeave } from 'vue-router'
import { Check, ChevronDown, ChevronsUpDown, Eye, EyeOff, ImageOff, Info, LoaderCircle, Plus, Trash2, TriangleAlert, Upload, X } from 'lucide-vue-next'
import ProductModifierDialog from './modifier-dialog.vue'
import IngredientDialog from './ingredients-dialog.vue'
import { Switch } from '@/components/ui/switch'
import { useToast } from '~/components/ui/toast/use-toast'
import { useMenu } from '@/composables/useMenu'
import { useOutlets } from '~/composables/useOutlets'
import { hasNoPrice } from '~/utils/productPrice'
import { UnitMeasurementOptions } from '@/constants/common'
import type { Ingredient, ModifierGroup, ModifierGroupOption, Product, ProductCategory, ProductSubCategory } from '@/types/menu'

// One page for a product: with ?id= it edits that product, without it makes a new one.
const LIST = '/product/products'
const route = useRoute()
const router = useRouter()
const { toast } = useToast()
const { me, getMe, checkPermission } = useUsers()
const menu = useMenu()
const { getOutletsOptions } = useOutlets()

const productId = computed(() => (route.query.id as string) || '')
const isNew = computed(() => !productId.value)
const businessId = computed(() => (me.value?.business_id as string) || '')
const canSave = computed(() => !!checkPermission(isNew.value ? 'create_product' : 'update_product'))

type NumberField = number | ''
const blank = () => ({
  name: '',
  description: '',
  price: '' as NumberField,
  cost: '' as NumberField,
  kcal: '' as NumberField,
  sort_order: 0 as NumberField,
  category_id: '',
  sub_category_id: '',
  is_active: true,
  is_store_outlet: true,
  is_grab_food: false,
  grab_food_price: '' as NumberField,
  is_shopee_food: false,
  shopee_food_price: '' as NumberField,
  modifier_groups: [] as ModifierGroup[],
  ingredients: [] as any[],
  modifier_options_id: '',
  outlet_ids: [] as string[],
})
const form = reactive(blank())
const errors = ref<Record<string, string>>({})

// What the server holds. `product` stays null for a new product.
const product = ref<Product | null>(null)
const categories = ref<ProductCategory[]>([])
const subCategories = ref<ProductSubCategory[]>([])
const outlets = ref<{ id: string, name: string }[]>([])
const outletIdsOnServer = ref<string[]>([])
const outletsLoaded = ref(false)
const modifierOptions = ref<ModifierGroupOption[]>([])
const optionImages = ref<Record<string, string>>({})

const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
// The settings few people need stay folded away until asked for, or until one of them needs fixing.
const moreOpen = ref(false)

// The form as it was loaded or last saved, to tell whether anything was changed.
const snapshot = ref('')
const imageFile = ref<File | null>(null)
const imagePreview = ref('')
const dirty = computed(() => !loading.value && (JSON.stringify(form) !== snapshot.value || !!imageFile.value))
onBeforeRouteLeave(() => !dirty.value || window.confirm('Leave without saving? Your changes will be lost.'))

const clearImage = () => {
  if (imagePreview.value) URL.revokeObjectURL(imagePreview.value)
  imageFile.value = null
  imagePreview.value = ''
}

// An amount for a money field: 13.9 is shown as 13.90, and nothing stays nothing.
const amount = (value: unknown) => (value === null || value === undefined || value === '' ? '' : Number(value).toFixed(2)) as unknown as NumberField

const load = async () => {
  loading.value = true
  loadError.value = ''
  errors.value = {}
  clearImage()
  try {
    const [cats, subs, outletOptions] = await Promise.all([
      menu.getAllCategories(businessId.value, 1, 1000),
      menu.getAllSubCategories(businessId.value, null as any, null as any).catch(() => null),
      getOutletsOptions(businessId.value).catch(() => null),
    ])
    categories.value = cats?.data ?? []
    subCategories.value = subs?.data ?? []
    outlets.value = (outletOptions ?? []) as { id: string, name: string }[]

    if (isNew.value) {
      product.value = null
      outletIdsOnServer.value = []
      outletsLoaded.value = outletOptions !== null
      // A new product goes on every outlet's menu unless an outlet is unticked.
      Object.assign(form, blank(), { outlet_ids: outlets.value.map((o) => o.id) })
      snapshot.value = JSON.stringify(form)
      return
    }

    const [found, onOutlets, images, options] = await Promise.all([
      menu.getProductByID(businessId.value, productId.value),
      menu.getProductOutlets(productId.value).catch(() => null),
      menu.getProductModifierOptionImages(productId.value).catch(() => []),
      menu.getModifierOptions(businessId.value).catch(() => null),
    ])
    if (!found) {
      loadError.value = 'This product is not on the menu any more.'
      return
    }
    product.value = found
    outletIdsOnServer.value = onOutlets?.outlet_ids ?? []
    outletsLoaded.value = outletOptions !== null && onOutlets !== null
    modifierOptions.value = options?.data ?? []
    optionImages.value = Object.fromEntries(images.map((image) => [image.modifier_options_id, image.image_url]))
    Object.assign(form, blank(), {
      name: found.name ?? '',
      description: found.description ?? '',
      price: amount(found.price),
      cost: found.cost ? amount(found.cost) : '',
      kcal: found.kcal ?? '',
      sort_order: found.sort_order ?? 0,
      category_id: found.product_category?.[0]?.id ?? '',
      sub_category_id: found.product_sub_category?.[0]?.id ?? '',
      is_active: !!found.is_active,
      is_store_outlet: !!found.is_store_outlet,
      is_grab_food: !!found.is_grab_food,
      grab_food_price: amount(found.grab_food_info?.grab_food_price),
      is_shopee_food: !!found.is_shopee_food,
      shopee_food_price: amount(found.shopee_food_info?.shopee_food_price),
      modifier_groups: JSON.parse(JSON.stringify(found.modifier_groups ?? [])),
      ingredients: JSON.parse(JSON.stringify(found.ingredients ?? [])),
      modifier_options_id: found.modifier_options_id ?? '',
      outlet_ids: [...outletIdsOnServer.value],
    })
    snapshot.value = JSON.stringify(form)
  } catch (error: any) {
    loadError.value = error?.data?.message || error?.message || 'The product could not be loaded.'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await getMe()
  await load()
})
// After a new product is created the same page carries on with its id.
watch(productId, load)

const title = computed(() => form.name.trim() || (isNew.value ? 'New product' : 'Product'))
const createdOn = computed(() => {
  const created = product.value?.created_at ? new Date(product.value.created_at) : null
  return created && !isNaN(created.getTime())
    ? created.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : ''
})
const subtitle = computed(() => {
  if (isNew.value) return 'Fill in the name, the price and the category. The rest can wait.'
  return [product.value?.sku ? `POS code ${product.value.sku}` : '', createdOn.value ? `Created ${createdOn.value}` : ''].filter(Boolean).join(' · ')
})
const otherCategories = computed(() => (product.value?.product_category ?? []).slice(1).map((c) => c.name))
const fromPos = computed(() => !!product.value?.sku)

// Whether customers will see the item, said in one line under the switch.
const seen = computed(() => {
  if (!form.is_store_outlet) return { text: 'Hidden. Customers cannot see this item.', icon: EyeOff, tone: 'bg-slate-100 text-slate-700' }
  if (!form.is_active) {
    return {
      text: fromPos.value
        ? 'Customers cannot see it yet: the POS has this item switched off. Switch it on at the POS.'
        : 'Customers cannot see it yet: Active is off under More settings.',
      icon: TriangleAlert,
      tone: 'bg-amber-50 text-amber-800',
    }
  }
  // Not on a new product: its price box is still empty, and the form already asks for it.
  if (!isNew.value && hasNoPrice(form.price, form.modifier_groups)) {
    return {
      text: fromPos.value
        ? 'Customers cannot see it yet: it has no price. The POS has to send its price, or choices with prices.'
        : 'Customers cannot see it yet: it has no price. Enter a price, or add choices that have prices.',
      icon: TriangleAlert,
      tone: 'bg-amber-50 text-amber-800',
    }
  }
  return { text: 'Customers can see and order this item.', icon: Eye, tone: 'bg-emerald-50 text-emerald-800' }
})

const validate = () => {
  const found: Record<string, string> = {}
  if (!form.name.trim()) found.name = 'Enter the product name.'
  // The server asks for a description when a product is made. One that comes from the POS has none, and saves without.
  if (isNew.value && !form.description.trim()) found.description = 'Enter a short description.'
  if (!form.category_id) found.category = 'Choose a category.'
  if (form.price === '' || Number(form.price) < 0) found.price = 'Enter the price, 0 or more.'
  if (Number(form.kcal) < 0) found.kcal = 'Calories cannot be below 0.'
  if (Number(form.cost) < 0) found.cost = 'The cost cannot be below 0.'
  if (form.is_grab_food && !(Number(form.grab_food_price) > 0)) found.grab = 'Enter the GrabFood price.'
  if (form.is_shopee_food && !(Number(form.shopee_food_price) > 0)) found.shopee = 'Enter the ShopeeFood price.'
  errors.value = found
  // A mistake in a folded-away setting has to be seen to be fixed.
  if (found.cost || found.grab || found.shopee) moreOpen.value = true
  return Object.values(found)[0] ?? ''
}

const numberOrNull = (value: NumberField) => (value === '' ? null : Number(value))
const payload = (id: string) => {
  const category = categories.value.find((c) => c.id === form.category_id)
  const subCategory = subCategories.value.find((s) => s.id === form.sub_category_id)
  return {
    id,
    business_id: businessId.value,
    name: form.name.trim(),
    description: form.description.trim(),
    price: Number(form.price),
    base_price: Number(form.price),
    cost: Number(form.cost) || 0,
    // Empty means no calorie line in the app. 0 would show "0 kcal".
    kcal: numberOrNull(form.kcal),
    sort_order: Math.trunc(Number(form.sort_order)) || 0,
    product_category: category ? [{ id: category.id, name: category.name, description: category.description ?? '' }] : [],
    product_sub_category: subCategory ? [{ id: subCategory.id, name: subCategory.name, description: subCategory.description ?? '' }] : [],
    is_active: form.is_active,
    is_store_outlet: form.is_store_outlet,
    is_grab_food: form.is_grab_food,
    is_shopee_food: form.is_shopee_food,
    grab_food_info: { grab_food_price: numberOrNull(form.grab_food_price) },
    shopee_food_info: { shopee_food_price: numberOrNull(form.shopee_food_price) },
    // Only the link and how many may be picked belong to the product; the group itself is edited under Choices & Add-ons.
    modifier_groups: form.modifier_groups.map((group: any) => ({
      id: group.id,
      name: group.name,
      max_selection: group.max_selection === '' || isNaN(Number(group.max_selection)) ? 1 : Math.max(0, Math.trunc(Number(group.max_selection))),
    })),
    ingredients: form.ingredients.map((i: any) => ({ id: i.id, ingredient_id: i.ingredient_id, name: i.name, unit: i.unit, quantity: Number(i.quantity) || 0 })),
    modifier_options_id: form.modifier_options_id || undefined,
  } as unknown as Product
}

const reason = (error: any) => error?.data?.message || error?.message || ''

const save = async () => {
  if (saving.value || !canSave.value) return
  const firstError = validate()
  if (firstError) {
    toast({ title: 'Something is missing', description: firstError, variant: 'destructive' })
    return
  }
  saving.value = true
  let id = productId.value
  try {
    if (!id) {
      // The basics make the product; the save below then stores the rest, the same way as for any product.
      const created: any = await menu.addProduct({ ...payload(''), modifier_groups: [], ingredients: [] })
      id = created?.id
      if (!id) throw new Error('The server did not confirm the new product.')
    }
    const answer: any = await menu.editProductByID(payload(id))
    // A save that was undone used to come back empty, with no error.
    if (!answer?.message) throw new Error('The server did not confirm the save, so nothing was changed. Try again.')

    const problems: string[] = []
    if (outletsLoaded.value) {
      for (const outlet of outlets.value) {
        const wanted = form.outlet_ids.includes(outlet.id)
        if (wanted === outletIdsOnServer.value.includes(outlet.id)) continue
        try {
          await menu.syncProductToOutlet({ business_id: businessId.value, outlet_id: outlet.id, product_id: id, is_add: wanted })
        } catch {
          problems.push(`${outlet.name} was not ${wanted ? 'added' : 'removed'}`)
        }
      }
    }
    if (imageFile.value) {
      try {
        await menu.uploadProductImage(id, imageFile.value)
      } catch (error: any) {
        problems.push(`the picture was not uploaded${reason(error) ? ` (${reason(error)})` : ''}`)
      }
    }
    toast(problems.length
      ? { title: 'Saved, except', description: `${problems.join('; ')}.`, variant: 'destructive' }
      : { title: isNew.value ? 'Product created' : 'Saved', description: form.name.trim(), variant: 'success' })

    // A new product carries on at its own address; the watch on the id loads it.
    if (isNew.value) await router.replace({ path: route.path, query: { id } })
    else await load()
  } catch (error: any) {
    const made = isNew.value && !!id
    toast({
      title: made ? 'Created, but not finished' : 'Not saved',
      description: made
        ? `The product was made with its name, price and category. The rest was not stored${reason(error) ? `: ${reason(error)}` : '.'}`
        : reason(error) || 'The product was not saved.',
      variant: 'destructive',
    })
    // A product that was made but not completed is opened, so that Save does not make it a second time.
    if (made) await router.replace({ path: route.path, query: { id } })
  } finally {
    saving.value = false
  }
}

// Picture. It is uploaded with Save.
const pictureFile = (event: Event, megabytes: number) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return null
  const problem = !['image/png', 'image/jpeg'].includes(file.type)
    ? 'Use a PNG or JPG file.'
    : file.size > megabytes * 1024 * 1024 ? `The file is larger than ${megabytes} MB.` : ''
  if (problem) toast({ title: 'Picture not added', description: problem, variant: 'destructive' })
  return problem ? null : file
}
const pickImage = (event: Event) => {
  const file = pictureFile(event, 4)
  if (!file) return
  clearImage()
  imageFile.value = file
  imagePreview.value = URL.createObjectURL(file)
}

// Choices (modifier groups)
const modifierDialog = ref(false)
const removeGroup = (group: ModifierGroup) => { form.modifier_groups = form.modifier_groups.filter((g) => g.id !== group.id) }
const optionNames = (group: ModifierGroup) => (group.modifier_options ?? []).map((o) => o.name).join(', ')

// A picture for one option on this product only. These are stored at once, not with Save.
const optionBusy = ref('')
const setOptionImage = async (option: ModifierGroupOption, event: Event) => {
  const file = pictureFile(event, 1)
  if (!file || !option.id) return
  optionBusy.value = option.id
  try {
    await menu.uploadProductModifierOptionImage(productId.value, option.id, file)
    const images = await menu.getProductModifierOptionImages(productId.value)
    optionImages.value = Object.fromEntries(images.map((image) => [image.modifier_options_id, image.image_url]))
    toast({ title: 'Picture stored', description: option.name, variant: 'success' })
  } catch (error: any) {
    toast({ title: 'Picture not stored', description: reason(error) || option.name, variant: 'destructive' })
  } finally {
    optionBusy.value = ''
  }
}
const clearOptionImage = async (option: ModifierGroupOption) => {
  if (!option.id) return
  optionBusy.value = option.id
  try {
    await menu.deleteProductModifierOptionImage(productId.value, option.id)
    const { [option.id]: _, ...rest } = optionImages.value
    optionImages.value = rest
    toast({ title: 'Picture removed', description: `${option.name} shows its own picture again.`, variant: 'success' })
  } catch (error: any) {
    toast({ title: 'Picture not removed', description: reason(error) || option.name, variant: 'destructive' })
  } finally {
    optionBusy.value = ''
  }
}

// Ingredients. A row from the server carries the ingredient in ingredient_id; one just picked is the ingredient itself.
const ingredientDialog = ref(false)
const pickedIngredients = ref<Ingredient[]>([])
const ingredientOf = (row: any) => row.ingredient_id ?? row.id
const openIngredients = () => {
  pickedIngredients.value = form.ingredients.map((row: any) => ({ ...row, id: ingredientOf(row) }))
  ingredientDialog.value = true
}
const mergeIngredients = (picked: Ingredient[]) => {
  const kept = form.ingredients.filter((row: any) => picked.some((p) => p.id === ingredientOf(row)))
  const added = picked
    .filter((p) => !kept.some((row: any) => ingredientOf(row) === p.id))
    .map((p) => ({ id: p.id, ingredient_id: p.id, name: p.name, unit: p.unit, quantity: 0 }))
  form.ingredients = [...kept, ...added]
}

const card = 'app-card p-4 sm:p-5'
const cardTitle = 'text-base font-semibold text-slate-900'
const label = 'block text-sm font-semibold text-slate-800'
const optional = 'font-normal text-slate-600'
// A field without its width, for the few narrow ones; `input` is the usual full-width field.
const field = 'block min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 disabled:bg-slate-50 disabled:text-slate-600'
const input = `${field} w-full`
const select = `${input} appearance-none pr-9`
const hint = 'mt-1 text-sm text-slate-600'
const errorText = 'mt-1 flex items-center gap-1 text-sm font-semibold text-red-700'
const smallButton = 'inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60'
const iconButton = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600'
const switchClass = 'shrink-0 data-[state=checked]:bg-emerald-600 data-[state=unchecked]:bg-slate-300'
const subTitle = 'text-sm font-semibold text-slate-900'
</script>

<template>
  <div class="min-h-full w-full">
    <!-- Stays in view while the page scrolls: where you are, and Save. -->
    <div class="sticky top-14 z-20 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:top-16 lg:px-8">
      <PageHeader :title="title" :back="LIST" :subtitle="subtitle">
        <NuxtLink :to="LIST" class="btn-outline">
          <X class="h-4 w-4" aria-hidden="true" />
          Close
        </NuxtLink>
        <button
          type="submit"
          form="product-form"
          class="btn-primary"
          :disabled="saving || loading || !!loadError || !canSave"
          :title="canSave ? undefined : 'Your account may not change products.'"
        >
          <component :is="saving ? LoaderCircle : Check" class="h-4 w-4" :class="saving ? 'animate-spin' : ''" aria-hidden="true" />
          {{ saving ? 'Saving...' : isNew ? 'Create product' : 'Save' }}
        </button>
      </PageHeader>
    </div>

    <div class="p-4 sm:p-6 lg:p-8">
      <div v-if="loadError" class="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        <span class="min-w-0 flex-1">{{ loadError }}</span>
        <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
        <NuxtLink :to="LIST" class="font-semibold underline underline-offset-2">Back to products</NuxtLink>
      </div>
      <div v-else-if="loading" class="app-card p-10 text-center text-sm text-slate-600">
        Loading the product...
      </div>

      <form v-else id="product-form" novalidate class="flex flex-col gap-4" @submit.prevent="save">
        <div v-if="fromPos" class="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <Info class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <span class="font-semibold">This item comes from the POS.</span>
            Here you can change its picture, description and calories, and show or hide it in the app.
            Change its price, category and choices at the POS: the POS sends those again, and a change made here is lost.
          </p>
        </div>

        <!-- The fieldset switches every field off at once while saving, or for an account that may only look. -->
        <fieldset :disabled="!canSave || saving" class="min-w-0">
          <legend class="sr-only">Product details</legend>
          <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div class="flex min-w-0 flex-col gap-4">
              <section :class="card" aria-labelledby="basics-title">
                <div class="flex items-baseline justify-between gap-3">
                  <h2 id="basics-title" :class="cardTitle">About the item</h2>
                  <span class="text-sm text-slate-600"><span class="font-bold text-red-700">*</span> must be filled in</span>
                </div>
                <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div class="sm:col-span-2">
                    <label for="product-name" :class="label">Name <span class="text-red-700">*</span></label>
                    <input id="product-name" v-model="form.name" type="text" autocomplete="off" :class="[input, 'mt-1']" :aria-invalid="!!errors.name" />
                    <p v-if="errors.name" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.name }}</p>
                  </div>

                  <div class="sm:col-span-2">
                    <label for="product-description" :class="label">
                      Description
                      <span v-if="isNew" class="text-red-700">*</span>
                      <span v-else :class="optional">(optional)</span>
                    </label>
                    <textarea id="product-description" v-model="form.description" rows="3" :class="[input, 'mt-1']" :aria-invalid="!!errors.description" />
                    <p v-if="errors.description" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.description }}</p>
                    <p v-else :class="hint">A line or two about the item. Customers read it in the app.</p>
                  </div>

                  <div>
                    <label for="product-price" :class="label">Price <span class="text-red-700">*</span></label>
                    <div class="relative mt-1">
                      <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] font-medium text-slate-600">RM</span>
                      <input id="product-price" v-model="form.price" type="number" min="0" step="0.01" inputmode="decimal" :class="[input, 'pl-11']" :aria-invalid="!!errors.price" />
                    </div>
                    <p v-if="errors.price" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.price }}</p>
                    <p v-else-if="fromPos" :class="hint">Set at the POS. The app shows the POS price of each outlet.</p>
                  </div>

                  <div>
                    <label for="product-kcal" :class="label">Calories <span :class="optional">(optional)</span></label>
                    <div class="relative mt-1">
                      <input id="product-kcal" v-model="form.kcal" type="number" min="0" step="1" inputmode="numeric" :class="[input, 'pr-14']" :aria-invalid="!!errors.kcal" />
                      <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[15px] font-medium text-slate-600">kcal</span>
                    </div>
                    <p v-if="errors.kcal" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.kcal }}</p>
                    <p v-else :class="hint">Leave empty to show no calories.</p>
                  </div>

                  <div>
                    <label for="product-category" :class="label">Category <span class="text-red-700">*</span></label>
                    <div class="relative mt-1">
                      <select id="product-category" v-model="form.category_id" :class="select" :aria-invalid="!!errors.category">
                        <option value="" disabled>Choose a category</option>
                        <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
                      </select>
                      <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                    </div>
                    <p v-if="errors.category" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.category }}</p>
                    <p v-else-if="otherCategories.length" :class="hint">Also in {{ otherCategories.join(', ') }}. Saving keeps only the category chosen here.</p>
                    <p v-else :class="hint">The group it sits under on the menu.</p>
                  </div>

                  <div v-if="subCategories.length">
                    <label for="product-sub-category" :class="label">Sub-category <span :class="optional">(optional)</span></label>
                    <div class="relative mt-1">
                      <select id="product-sub-category" v-model="form.sub_category_id" :class="select">
                        <option value="">None</option>
                        <option v-for="s in subCategories" :key="s.id" :value="s.id">{{ s.name }}</option>
                      </select>
                      <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                    </div>
                  </div>
                </div>
              </section>

              <section :class="card" aria-labelledby="choices-title">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="min-w-0">
                    <h2 id="choices-title" :class="cardTitle">Choices and add-ons</h2>
                    <p class="text-sm text-slate-600">What a customer picks with this item, such as a size, a side or extras.</p>
                  </div>
                  <button type="button" :class="smallButton" @click="modifierDialog = true">
                    <Plus class="h-4 w-4" aria-hidden="true" />
                    Add or remove
                  </button>
                </div>
                <p v-if="!form.modifier_groups.length" class="mt-4 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-600">
                  Customers pick nothing with this item.
                </p>
                <ul v-else class="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  <li v-for="group in form.modifier_groups" :key="group.id" class="p-3">
                    <div class="flex flex-wrap items-center gap-3">
                      <div class="min-w-0 flex-1 basis-48">
                        <p class="truncate text-[15px] font-semibold text-slate-900">{{ group.name }}</p>
                        <p class="truncate text-sm text-slate-600">{{ optionNames(group) || 'Nothing to pick from yet' }}</p>
                      </div>
                      <label class="flex items-center gap-2 text-sm font-medium text-slate-700">
                        How many can be picked
                        <input v-model="group.max_selection" type="number" min="0" step="1" inputmode="numeric" :class="[field, 'w-20']" />
                      </label>
                      <button type="button" :class="iconButton" :aria-label="`Take ${group.name} off this item`" title="Take off this item" @click="removeGroup(group)">
                        <Trash2 class="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    <details v-if="!isNew && group.modifier_options?.length" class="mt-2">
                      <summary class="w-fit cursor-pointer rounded py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                        Pictures of these choices on this item
                      </summary>
                      <p class="mt-1 text-sm text-slate-600">A picture added here shows on this item only, and is stored at once. Without one, the choice shows its usual picture.</p>
                      <ul class="mt-2 divide-y divide-slate-100">
                        <li v-for="option in group.modifier_options" :key="option.id" class="flex flex-wrap items-center gap-3 py-2">
                          <img v-if="optionImages[option.id as string] || option.image_url" :src="optionImages[option.id as string] || option.image_url" alt="" class="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-contain" />
                          <span v-else class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            <ImageOff class="h-5 w-5" aria-hidden="true" />
                          </span>
                          <div class="min-w-0 flex-1">
                            <p class="truncate text-[15px] text-slate-900">{{ option.name }}</p>
                            <p class="text-sm text-slate-600">{{ optionImages[option.id as string] ? 'Own picture on this item' : 'Its usual picture' }}</p>
                          </div>
                          <LoaderCircle v-if="optionBusy === option.id" class="h-5 w-5 animate-spin text-slate-500" aria-label="Working" />
                          <label :class="[smallButton, 'cursor-pointer focus-within:ring-2 focus-within:ring-emerald-600']">
                            <Upload class="h-4 w-4" aria-hidden="true" />
                            Add picture
                            <input type="file" accept="image/png,image/jpeg" class="sr-only" :aria-label="`Add a picture for ${option.name}`" :disabled="!!optionBusy" @change="(event) => setOptionImage(option, event)" />
                          </label>
                          <button v-if="optionImages[option.id as string]" type="button" :class="iconButton" :aria-label="`Remove the picture of ${option.name} on this item`" title="Remove this picture" :disabled="!!optionBusy" @click="clearOptionImage(option)">
                            <Trash2 class="h-5 w-5" aria-hidden="true" />
                          </button>
                        </li>
                      </ul>
                    </details>
                  </li>
                </ul>
              </section>
            </div>

            <div class="flex min-w-0 flex-col gap-4">
              <section :class="card" aria-labelledby="visibility-title">
                <div class="flex items-center justify-between gap-4">
                  <h2 id="visibility-title" :class="cardTitle">Show in app</h2>
                  <Switch :checked="form.is_store_outlet" :class="switchClass" aria-labelledby="visibility-title" @update:checked="(value: boolean) => { form.is_store_outlet = value }" />
                </div>
                <p class="mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm font-medium" :class="seen.tone" role="status">
                  <component :is="seen.icon" class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {{ seen.text }}
                </p>
                <p v-if="fromPos" :class="hint">The POS does not change this switch. It stays as you set it.</p>
              </section>

              <section :class="card" aria-labelledby="picture-title">
                <h2 id="picture-title" :class="cardTitle">Picture</h2>
                <div class="mt-4 flex items-center gap-4">
                  <img v-if="imagePreview || product?.image_url" :src="imagePreview || product?.image_url" alt="" class="h-28 w-28 shrink-0 rounded-xl border border-slate-200 object-cover" />
                  <span v-else class="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <ImageOff class="h-8 w-8" aria-hidden="true" />
                  </span>
                  <div class="min-w-0">
                    <label :class="[smallButton, 'cursor-pointer focus-within:ring-2 focus-within:ring-emerald-600']">
                      <Upload class="h-4 w-4" aria-hidden="true" />
                      {{ imagePreview || product?.image_url ? 'Change picture' : 'Add picture' }}
                      <input type="file" accept="image/png,image/jpeg" class="sr-only" @change="pickImage" />
                    </label>
                    <p :class="hint">PNG or JPG, up to 4 MB.</p>
                    <p v-if="imageFile" class="mt-1 text-sm font-semibold text-amber-800">
                      Not stored yet. Press {{ isNew ? 'Create product' : 'Save' }}.
                      <button type="button" class="underline underline-offset-2" @click="clearImage">Undo</button>
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <!-- Settings few people need, folded away -->
          <details class="app-card mt-4" :open="moreOpen" @toggle="moreOpen = ($event.target as HTMLDetailsElement).open">
            <summary class="flex min-h-[56px] cursor-pointer list-none items-center gap-3 rounded-xl px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:px-5 [&::-webkit-details-marker]:hidden">
              <ChevronDown class="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 motion-reduce:transition-none" :class="moreOpen ? 'rotate-180' : ''" aria-hidden="true" />
              <span>
                <span class="block text-base font-semibold text-slate-900">More settings</span>
                <span class="block text-sm text-slate-600">Outlets, delivery apps, cost, order on the menu, ingredients. Most items never need these.</span>
              </span>
            </summary>

            <div class="grid grid-cols-1 gap-x-8 gap-y-6 border-t border-slate-200 p-4 sm:p-5 lg:grid-cols-2">
              <div>
                <h3 :class="subTitle">Cost and order</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="product-cost" :class="label">Cost <span :class="optional">(optional)</span></label>
                    <div class="relative mt-1">
                      <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] font-medium text-slate-600">RM</span>
                      <input id="product-cost" v-model="form.cost" type="number" min="0" step="0.01" inputmode="decimal" :class="[input, 'pl-11']" :aria-invalid="!!errors.cost" />
                    </div>
                    <p v-if="errors.cost" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.cost }}</p>
                    <p v-else :class="hint">What it costs to make.</p>
                  </div>
                  <div>
                    <label for="product-order" :class="label">Place on the menu</label>
                    <input id="product-order" v-model="form.sort_order" type="number" min="0" step="1" inputmode="numeric" :class="[input, 'mt-1']" />
                    <p :class="hint">Lower numbers come first.</p>
                  </div>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between gap-4">
                  <h3 id="active-label" :class="subTitle">Active</h3>
                  <Switch :checked="form.is_active" :class="switchClass" aria-labelledby="active-label" @update:checked="(value: boolean) => { form.is_active = value }" />
                </div>
                <p :class="hint">
                  {{ fromPos
                    ? 'The POS sets this each time it sends its menu, so a change here does not last. To keep an item away from customers, use Show in app.'
                    : 'Off takes the item off the menu everywhere.' }}
                </p>
              </div>

              <div v-if="outlets.length">
                <h3 :class="subTitle">Outlets</h3>
                <p v-if="!outletsLoaded" :class="hint">The outlets of this item could not be loaded, so they are left as they are.</p>
                <template v-else>
                  <p :class="hint">The outlets that have this item on their menu.</p>
                  <ul class="mt-2 flex flex-col gap-1">
                    <li v-for="outlet in outlets" :key="outlet.id">
                      <label class="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-2 text-[15px] text-slate-900 hover:bg-slate-50">
                        <input v-model="form.outlet_ids" type="checkbox" :value="outlet.id" class="h-5 w-5 accent-emerald-600" />
                        {{ outlet.name }}
                      </label>
                    </li>
                  </ul>
                  <p v-if="fromPos" :class="hint">The POS puts an item back on an outlet's menu when it next sends that outlet's menu.</p>
                </template>
              </div>

              <div>
                <h3 :class="subTitle">Delivery apps</h3>
                <div class="mt-3 flex items-center justify-between gap-4">
                  <p id="grab-label" class="text-[15px] text-slate-900">Sell on GrabFood</p>
                  <Switch :checked="form.is_grab_food" :class="switchClass" aria-labelledby="grab-label" @update:checked="(value: boolean) => { form.is_grab_food = value }" />
                </div>
                <div v-if="form.is_grab_food" class="mt-2">
                  <label for="grab-price" :class="label">GrabFood price <span class="text-red-700">*</span></label>
                  <div class="relative mt-1">
                    <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] font-medium text-slate-600">RM</span>
                    <input id="grab-price" v-model="form.grab_food_price" type="number" min="0" step="0.01" inputmode="decimal" :class="[input, 'pl-11']" :aria-invalid="!!errors.grab" />
                  </div>
                  <p v-if="errors.grab" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.grab }}</p>
                </div>
                <div class="mt-3 flex items-center justify-between gap-4 border-t border-slate-100 pt-3">
                  <p id="shopee-label" class="text-[15px] text-slate-900">Sell on ShopeeFood</p>
                  <Switch :checked="form.is_shopee_food" :class="switchClass" aria-labelledby="shopee-label" @update:checked="(value: boolean) => { form.is_shopee_food = value }" />
                </div>
                <div v-if="form.is_shopee_food" class="mt-2">
                  <label for="shopee-price" :class="label">ShopeeFood price <span class="text-red-700">*</span></label>
                  <div class="relative mt-1">
                    <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] font-medium text-slate-600">RM</span>
                    <input id="shopee-price" v-model="form.shopee_food_price" type="number" min="0" step="0.01" inputmode="decimal" :class="[input, 'pl-11']" :aria-invalid="!!errors.shopee" />
                  </div>
                  <p v-if="errors.shopee" :class="errorText" role="alert"><TriangleAlert class="h-4 w-4" aria-hidden="true" />{{ errors.shopee }}</p>
                </div>
              </div>

              <div class="lg:col-span-2">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="min-w-0">
                    <h3 :class="subTitle">Ingredients</h3>
                    <p class="text-sm text-slate-600">What one serving uses, for counting stock.</p>
                  </div>
                  <button type="button" :class="smallButton" @click="openIngredients">
                    <Plus class="h-4 w-4" aria-hidden="true" />
                    Add or remove
                  </button>
                </div>
                <ul v-if="form.ingredients.length" class="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  <li v-for="row in form.ingredients" :key="ingredientOf(row)" class="flex flex-wrap items-center gap-3 p-3">
                    <p class="min-w-0 flex-1 basis-40 truncate text-[15px] font-medium text-slate-900">{{ row.name }}</p>
                    <input v-model="row.quantity" type="number" min="0" step="any" inputmode="decimal" :class="[field, 'w-24']" :aria-label="`How much ${row.name}`" />
                    <select v-model="row.unit" :class="[field, 'w-24']" :aria-label="`Unit for ${row.name}`">
                      <option v-for="unit in UnitMeasurementOptions" :key="unit" :value="unit">{{ unit }}</option>
                    </select>
                    <button type="button" :class="iconButton" :aria-label="`Take ${row.name} off this item`" title="Take off this item" @click="form.ingredients = form.ingredients.filter((other) => other !== row)">
                      <Trash2 class="h-5 w-5" aria-hidden="true" />
                    </button>
                  </li>
                </ul>
              </div>

              <div v-if="modifierOptions.length" class="lg:col-span-2">
                <h3 :class="subTitle">Also sold as a choice of another item</h3>
                <label for="product-modifier-option" :class="hint">
                  For an item that customers can also pick as an add-on. Sales reports then count it under that choice.
                </label>
                <div class="relative mt-2 max-w-md">
                  <select id="product-modifier-option" v-model="form.modifier_options_id" :class="select">
                    <option value="">No</option>
                    <option v-for="option in modifierOptions" :key="option.id" :value="option.id">{{ option.name }}</option>
                  </select>
                  <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                </div>
              </div>
            </div>
          </details>
        </fieldset>
      </form>
    </div>

    <ProductModifierDialog
      v-if="modifierDialog"
      v-model="modifierDialog"
      :selected-modifiers="form.modifier_groups"
      @selected-modifiers="(groups: ModifierGroup[]) => { form.modifier_groups = groups }"
    />
    <IngredientDialog
      v-if="ingredientDialog"
      v-model="ingredientDialog"
      :selected-ingredients="pickedIngredients"
      @selected-ingredients="mergeIngredients"
    />
  </div>
</template>
