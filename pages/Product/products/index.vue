<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { ChevronsUpDown, Ellipsis, Eye, EyeOff, ImageOff, LoaderCircle, Pencil, Plus, RefreshCw, Search, ShoppingBag, Trash2, TriangleAlert } from 'lucide-vue-next'
import { hasNoPrice } from '~/utils/productPrice'
import CustomPagination from '~/components/custom/CustomPagination.vue'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useToast } from '~/components/ui/toast/use-toast'
import { useMenu } from '@/composables/useMenu'
import type { Product, ProductCategory } from '@/types/menu'

const { me, getMe, isBusinessAdmin, checkPermission } = useUsers()
const { getAllMenuProducts, deleteProductByID, getAllCategories, setProductStoreOutlet, syncMenuToGrab, syncMenuToShopeeForAllOutlets } = useMenu()
const { toast } = useToast()

const businessId = computed(() => (me.value?.business_id as string) || '')
const canEdit = computed(() => !!checkPermission('update_product') || !!checkPermission('create_product'))
const canDelete = computed(() => !!checkPermission('delete_product'))

// Filters. "all" stands for no filter.
const ALL = 'all'
const search = ref('')
const category = ref(ALL)
// One question, "can customers see it?", with its three answers.
const seen = ref<'all' | 'shown' | 'hidden' | 'pos-off'>(ALL)
const page = ref(1)
const pageSize = ref(20)
const hasFilter = computed(() => !!search.value.trim() || category.value !== ALL || seen.value !== ALL)

const products = ref<Product[]>([])
const categories = ref<ProductCategory[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const loadError = ref('')

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const body: Record<string, unknown> = { business_id: businessId.value, page: page.value, page_size: pageSize.value }
    if (search.value.trim()) body.search = search.value.trim()
    if (category.value !== ALL) body.category_id = category.value
    if (seen.value === 'shown') Object.assign(body, { status: 'active', is_store_outlet: true })
    if (seen.value === 'hidden') body.is_store_outlet = false
    if (seen.value === 'pos-off') body.status = 'inactive'
    const res: any = await getAllMenuProducts(body as any)
    products.value = res?.data ?? []
    total.value = res?.meta?.total ?? 0
    totalPages.value = Math.max(1, res?.meta?.total_pages ?? 1)
    // Rows that are no longer on the page cannot stay selected.
    selectedIds.value = selectedIds.value.filter((id) => products.value.some((p) => p.id === id))
  } catch (error: any) {
    products.value = []
    total.value = 0
    totalPages.value = 1
    loadError.value = error?.data?.message || error?.message || 'The products could not be loaded.'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await getMe()
  getAllCategories(businessId.value, 1, 1000).then((res) => { categories.value = res.data ?? [] })
  await load()
})

// A filter change starts again from the first page. Typing waits for a pause before asking the server.
watch([category, seen, pageSize], () => { page.value = 1; load() })
watchDebounced(search, () => { page.value = 1; load() }, { debounce: 300 })
const goToPage = (next: number) => { page.value = next; load() }
const clearFilters = () => { search.value = ''; category.value = ALL; seen.value = ALL }

const money = (value: unknown) => `RM ${Number(value || 0).toFixed(2)}`
const categoryLine = (product: Product) => (product.product_category ?? []).map((c) => c.name).join(', ')
const editPath = (product: Product) => ({ path: '/product/products/product-edit', query: { id: product.id } })

// Whether customers see the item, in a word, a picture and a colour.
const seenState = (product: Product) => {
  if (!product.is_store_outlet) return { word: 'Hidden', icon: EyeOff, tone: 'text-slate-600', title: 'Hidden from the app. Switch it on to show it.' }
  if (!product.is_active) return { word: 'Off at the POS', icon: TriangleAlert, tone: 'text-amber-700', title: 'The POS has this item switched off, so customers cannot see it. Switch it on at the POS.' }
  if (hasNoPrice(product.price, product.modifier_groups)) return { word: 'No price yet', icon: TriangleAlert, tone: 'text-amber-700', title: 'Not in the app: it has no price. The POS has to send its price, or choices with prices.' }
  return { word: 'Shown', icon: Eye, tone: 'text-emerald-700', title: 'Customers can see and order this item.' }
}

// The switch on each row. The row changes at once and goes back if the server refuses.
const switching = ref<Record<string, boolean>>({})
const setShown = async (product: Product, shown: boolean) => {
  if (switching.value[product.id]) return
  switching.value = { ...switching.value, [product.id]: true }
  product.is_store_outlet = shown
  try {
    await setProductStoreOutlet(businessId.value, product.id, shown)
    toast({ title: shown ? 'Shown in the app' : 'Hidden from the app', description: product.name, variant: 'success' })
  } catch (error: any) {
    product.is_store_outlet = !shown
    toast({ title: 'Not saved', description: error?.data?.message || error?.message || `${product.name} was not changed.`, variant: 'destructive' })
  } finally {
    const { [product.id]: _, ...rest } = switching.value
    switching.value = rest
  }
}

// Selection, for the actions on several products at once.
const selectedIds = ref<string[]>([])
const allOnPageSelected = computed(() => products.value.length > 0 && products.value.every((p) => selectedIds.value.includes(p.id)))
const toggleRow = (id: string) => {
  selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter((x) => x !== id) : [...selectedIds.value, id]
}
const toggleAllOnPage = () => { selectedIds.value = allOnPageSelected.value ? [] : products.value.map((p) => p.id) }
const selected = computed(() => products.value.filter((p) => selectedIds.value.includes(p.id)))

const bulkWorking = ref(false)
const bulkSetShown = async (shown: boolean) => {
  bulkWorking.value = true
  let failed = 0
  for (const product of selected.value) {
    try {
      await setProductStoreOutlet(businessId.value, product.id, shown)
      product.is_store_outlet = shown
    } catch {
      failed++
    }
  }
  bulkWorking.value = false
  const done = selected.value.length - failed
  toast(failed
    ? { title: 'Some were not saved', description: `${done} changed, ${failed} failed. Try those again.`, variant: 'destructive' }
    : { title: shown ? 'Shown in the app' : 'Hidden from the app', description: `${done} ${done === 1 ? 'product' : 'products'}`, variant: 'success' })
  if (!failed) selectedIds.value = []
  if (seen.value !== ALL) await load()
}

// Delete: one product from its row, or the selected ones.
const toDelete = ref<Product[]>([])
const deleting = ref(false)
const confirmDelete = async () => {
  deleting.value = true
  const results = await Promise.allSettled(toDelete.value.map((product) => deleteProductByID(product, businessId.value)))
  const failed = results.filter((r) => r.status === 'rejected').length
  const done = results.length - failed
  deleting.value = false
  toDelete.value = []
  selectedIds.value = []
  toast(failed
    ? { title: 'Some were not deleted', description: `${done} deleted, ${failed} failed.`, variant: 'destructive' }
    : { title: 'Deleted', description: `${done} ${done === 1 ? 'product' : 'products'}`, variant: 'success' })
  await load()
}

// Sends the menu to GrabFood and ShopeeFood.
const syncing = ref(false)
const syncDeliveryMenus = async () => {
  syncing.value = true
  const outcomes = await Promise.allSettled([syncMenuToGrab(businessId.value), syncMenuToShopeeForAllOutlets(businessId.value)])
  syncing.value = false
  const names = ['GrabFood', 'ShopeeFood']
  const failed = names.filter((_, i) => outcomes[i].status === 'rejected')
  toast(failed.length
    ? { title: 'Sync not started', description: `${failed.join(' and ')} did not accept the menu.`, variant: 'destructive' }
    : { title: 'Sync started', description: 'GrabFood and ShopeeFood are updating in the background.', variant: 'success' })
}

const selectClass = 'h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600'
const pill = 'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium'
const barButton = 'inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-white/10 px-3 font-medium hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50'
</script>

<template>
  <div class="app-page">
    <PageHeader subtitle="Everything on the menu. Use the switch to show or hide an item in the app.">
      <button
        v-if="isBusinessAdmin() && checkPermission('create_product')"
        type="button"
        class="btn-outline"
        :disabled="syncing"
        title="Send the menu to GrabFood and ShopeeFood for every outlet. Large menus take a while."
        @click="syncDeliveryMenus"
      >
        <component :is="syncing ? LoaderCircle : RefreshCw" class="h-4 w-4" :class="syncing ? 'animate-spin' : ''" aria-hidden="true" />
        Send menu to Grab and Shopee
      </button>
      <NuxtLink v-if="checkPermission('create_product')" to="/product/products/product-edit" class="btn-primary">
        <Plus class="h-4 w-4" aria-hidden="true" />
        Add product
      </NuxtLink>
    </PageHeader>

    <!-- Search and filters -->
    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div class="relative min-w-0 sm:w-80">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          aria-label="Search products by name"
          placeholder="Search by name"
          class="h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>
      <label class="relative block sm:w-56">
        <span class="sr-only">Category</span>
        <select v-model="category" :class="selectClass">
          <option :value="ALL">All categories</option>
          <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      </label>
      <label class="relative block sm:w-56">
        <span class="sr-only">Shown to customers or not</span>
        <select v-model="seen" :class="selectClass">
          <option :value="ALL">Shown and hidden</option>
          <option value="shown">Shown to customers</option>
          <option value="hidden">Hidden</option>
          <option value="pos-off">Off at the POS</option>
        </select>
        <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      </label>
      <button v-if="hasFilter" type="button" class="min-h-[44px] rounded px-2 text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="clearFilters">
        Clear
      </button>
      <p class="text-sm text-slate-600 sm:ml-auto">
        <span class="font-semibold tabular-nums text-slate-900">{{ total.toLocaleString('en-US') }}</span>
        {{ total === 1 ? 'product' : 'products' }}
      </p>
    </div>

    <!-- Actions on the selected products -->
    <div
      v-if="selectedIds.length"
      class="flex flex-wrap items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white"
      role="region"
      aria-label="Actions for the selected products"
    >
      <span class="font-semibold tabular-nums">{{ selectedIds.length }} selected</span>
      <span class="mx-1 h-5 w-px bg-slate-600" aria-hidden="true" />
      <template v-if="canEdit">
        <button type="button" :class="barButton" :disabled="bulkWorking" @click="bulkSetShown(true)">
          <Eye class="h-4 w-4" aria-hidden="true" />
          Show in app
        </button>
        <button type="button" :class="barButton" :disabled="bulkWorking" @click="bulkSetShown(false)">
          <EyeOff class="h-4 w-4" aria-hidden="true" />
          Hide from app
        </button>
      </template>
      <button v-if="canDelete" type="button" :class="barButton" :disabled="bulkWorking" @click="toDelete = selected">
        <Trash2 class="h-4 w-4" aria-hidden="true" />
        Delete
      </button>
      <LoaderCircle v-if="bulkWorking" class="h-4 w-4 animate-spin" aria-label="Saving" />
      <button type="button" class="ml-auto min-h-[40px] rounded-md px-2 text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" @click="selectedIds = []">Cancel</button>
    </div>

    <!-- The list -->
    <div v-if="loadError" class="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <span class="min-w-0 flex-1">{{ loadError }}</span>
      <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
    </div>
    <div v-else-if="loading && !products.length" class="app-card p-10 text-center text-sm text-slate-600">
      Loading products...
    </div>
    <div v-else-if="!products.length" class="app-card p-10 text-center">
      <ShoppingBag class="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
      <h2 class="mt-2 text-base font-semibold text-slate-900">{{ hasFilter ? 'Nothing found' : 'No products yet' }}</h2>
      <p class="mt-1 text-sm text-slate-600">
        {{ hasFilter ? 'Try another name, or clear the filters to see everything.' : 'Products arrive from the POS, or add one here.' }}
      </p>
      <button v-if="hasFilter" type="button" class="btn-outline mt-4" @click="clearFilters">Clear the filters</button>
    </div>

    <div v-else class="app-card overflow-hidden" :aria-busy="loading">
      <!-- relative: keeps the hidden screen-reader labels of the table inside this scrolling box, or a phone page grows as wide as the table -->
      <div class="relative overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-100 text-left text-sm font-medium text-slate-600">
              <th scope="col" class="w-12 px-3 py-3">
                <input type="checkbox" class="h-5 w-5 align-middle accent-slate-800" :checked="allOnPageSelected" aria-label="Select all products on this page" @change="toggleAllOnPage" />
              </th>
              <th scope="col" class="min-w-[16rem] px-3 py-3">Product</th>
              <th scope="col" class="hidden min-w-[10rem] px-3 py-3 xl:table-cell">Choices</th>
              <th scope="col" class="px-3 py-3 text-right">Price</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3">Show in app</th>
              <th scope="col" class="px-3 py-3"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody :class="loading ? 'opacity-60' : ''">
            <tr
              v-for="product in products"
              :key="product.id"
              class="border-b border-slate-100 align-middle last:border-b-0 hover:bg-slate-50/70"
              :class="selectedIds.includes(product.id) ? 'bg-slate-50' : ''"
            >
              <td class="px-3 py-3">
                <input type="checkbox" class="h-5 w-5 align-middle accent-slate-800" :checked="selectedIds.includes(product.id)" :aria-label="`Select ${product.name}`" @change="toggleRow(product.id)" />
              </td>
              <td class="px-3 py-3">
                <div class="flex items-center gap-3">
                  <img v-if="product.image_url" :src="product.image_url" alt="" class="h-12 w-12 shrink-0 rounded-lg object-cover" loading="lazy" />
                  <span v-else class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400" title="No picture yet">
                    <ImageOff class="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div class="min-w-0">
                    <NuxtLink :to="editPath(product)" class="block truncate rounded text-[15px] font-semibold text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                      {{ product.name }}
                    </NuxtLink>
                    <p class="truncate text-sm text-slate-600">{{ categoryLine(product) || 'No category' }}</p>
                  </div>
                </div>
              </td>
              <td class="hidden px-3 py-3 xl:table-cell">
                <div v-if="product.modifier_groups?.length" class="flex max-w-xs flex-wrap items-center gap-1">
                  <span v-for="group in product.modifier_groups.slice(0, 2)" :key="group.id" :class="[pill, 'border-slate-200 bg-white text-slate-700']">{{ group.name }}</span>
                  <span
                    v-if="product.modifier_groups.length > 2"
                    :class="[pill, 'border-slate-200 bg-slate-50 text-slate-600']"
                    :title="product.modifier_groups.slice(2).map((g) => g.name).join(', ')"
                  >+{{ product.modifier_groups.length - 2 }}</span>
                </div>
                <span v-else class="text-slate-400" aria-label="None">-</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right text-[15px] font-medium tabular-nums text-slate-900">{{ money(product.price) }}</td>
              <td class="px-3 py-3">
                <div class="flex items-center gap-3" :title="seenState(product).title">
                  <Switch
                    :checked="!!product.is_store_outlet"
                    :disabled="!canEdit || !!switching[product.id]"
                    class="shrink-0 data-[state=checked]:bg-emerald-600 data-[state=unchecked]:bg-slate-300"
                    :aria-label="`Show ${product.name} in the app`"
                    @update:checked="(value: boolean) => setShown(product, value)"
                  />
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold" :class="seenState(product).tone">
                    <component :is="seenState(product).icon" class="h-4 w-4" aria-hidden="true" />
                    {{ seenState(product).word }}
                  </span>
                </div>
              </td>
              <td class="px-3 py-3">
                <div class="flex items-center justify-end gap-1">
                  <NuxtLink
                    :to="editPath(product)"
                    class="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    :aria-label="`Edit ${product.name}`"
                  >
                    <Pencil class="h-4 w-4" aria-hidden="true" />
                    Edit
                  </NuxtLink>
                  <DropdownMenu v-if="canDelete">
                    <DropdownMenuTrigger
                      class="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      :aria-label="`More for ${product.name}`"
                      title="More"
                    >
                      <Ellipsis class="h-5 w-5" aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem class="min-h-[40px] cursor-pointer text-red-600 focus:text-red-700" @select="toDelete = [product]">
                        <Trash2 class="mr-2 h-4 w-4" aria-hidden="true" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="border-t border-slate-100 px-2 pb-4 [&>div]:mt-4">
        <CustomPagination
          :current-page="page"
          :total-pages="totalPages"
          :page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          @page-change="goToPage"
          @page-size-change="(size: number) => { pageSize = size }"
        />
      </div>
    </div>

    <!-- Delete -->
    <AlertDialog :open="toDelete.length > 0" @update:open="(open: boolean) => { if (!open) toDelete = [] }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete {{ toDelete.length === 1 ? toDelete[0].name : `${toDelete.length} products` }}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This takes {{ toDelete.length === 1 ? 'it' : 'them' }} off the menu for good. It cannot be undone here.
            An item that is still on the POS comes back the next time the POS sends its menu.
            To only keep an item away from customers, cancel and switch Show in app off.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter class="gap-2">
          <AlertDialogCancel class="btn-outline mt-0" :disabled="deleting">Cancel</AlertDialogCancel>
          <button type="button" class="btn-danger" :disabled="deleting" @click="confirmDelete">
            <Trash2 class="h-4 w-4" aria-hidden="true" />
            {{ deleting ? 'Deleting...' : 'Delete' }}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
