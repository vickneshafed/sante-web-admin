<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { ChevronsUpDown, Ellipsis, ImageOff, LoaderCircle, Pencil, Plus, RefreshCw, Search, ShoppingBag, Trash2 } from 'lucide-vue-next'
import PageHeader from '~/components/custom/shell/PageHeader.vue'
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
const status = ref(ALL)
const inApp = ref(ALL)
const page = ref(1)
const pageSize = ref(20)
const hasFilter = computed(() => !!search.value.trim() || category.value !== ALL || status.value !== ALL || inApp.value !== ALL)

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
    if (status.value !== ALL) body.status = status.value
    if (inApp.value !== ALL) body.is_store_outlet = inApp.value === 'shown'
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
watch([category, status, inApp, pageSize], () => { page.value = 1; load() })
watchDebounced(search, () => { page.value = 1; load() }, { debounce: 300 })
const goToPage = (next: number) => { page.value = next; load() }
const clearFilters = () => { search.value = ''; category.value = ALL; status.value = ALL; inApp.value = ALL }

const money = (value: unknown) => `RM ${Number(value || 0).toFixed(2)}`
const categoryLine = (product: Product) => (product.product_category ?? []).map((c) => c.name).join(', ')
const editPath = (product: Product) => ({ path: '/product/products/product-edit', query: { id: product.id } })

// Show in app: the switch on each row. The row changes at once and goes back if the server refuses.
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
  if (inApp.value !== ALL) await load()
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

const selectClass = 'h-[38px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600'
const pill = 'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium'
const outlineButton = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60'
</script>

<template>
  <div class="flex min-h-full w-full flex-col gap-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Products" subtitle="What is on the menu, and what the app shows.">
      <button
        v-if="isBusinessAdmin() && checkPermission('create_product')"
        type="button"
        :class="outlineButton"
        :disabled="syncing"
        title="Send the menu to GrabFood and ShopeeFood for every outlet. Large menus take a while."
        @click="syncDeliveryMenus"
      >
        <component :is="syncing ? LoaderCircle : RefreshCw" class="h-4 w-4 text-slate-500" :class="syncing ? 'animate-spin' : ''" aria-hidden="true" />
        Sync delivery menus
      </button>
      <NuxtLink
        v-if="checkPermission('create_product')"
        to="/product/products/product-edit"
        class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-medium text-white shadow-sm hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />
        Add product
      </NuxtLink>
    </PageHeader>

    <!-- Search and filters -->
    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div class="relative min-w-0 sm:w-72">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          aria-label="Search products by name"
          placeholder="Search products"
          class="h-[38px] w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>
      <label class="relative block sm:w-52">
        <span class="sr-only">Category</span>
        <select v-model="category" :class="selectClass">
          <option :value="ALL">All categories</option>
          <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      </label>
      <label class="relative block sm:w-40">
        <span class="sr-only">Status</span>
        <select v-model="status" :class="selectClass">
          <option :value="ALL">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      </label>
      <label class="relative block sm:w-48">
        <span class="sr-only">Shown in the app or hidden</span>
        <select v-model="inApp" :class="selectClass">
          <option :value="ALL">Shown and hidden</option>
          <option value="shown">Shown in app</option>
          <option value="hidden">Hidden from app</option>
        </select>
        <ChevronsUpDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      </label>
    </div>

    <div class="flex min-h-[1.5rem] flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
      <p>
        <span class="font-semibold tabular-nums text-slate-900">{{ total.toLocaleString('en-US') }}</span>
        {{ total === 1 ? 'product' : 'products' }}
      </p>
      <button v-if="hasFilter" type="button" class="rounded text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" @click="clearFilters">
        Clear filters
      </button>
      <p class="text-xs text-slate-500 sm:ml-auto">The app shows an item when it is Active and Show in app is on.</p>
    </div>

    <!-- Actions on the selected products -->
    <div
      v-if="selectedIds.length"
      class="flex flex-wrap items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white"
      role="region"
      aria-label="Actions for the selected products"
    >
      <span class="font-medium tabular-nums">{{ selectedIds.length }} selected</span>
      <button type="button" class="rounded-md px-2 py-1 text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" @click="selectedIds = []">Clear</button>
      <span class="mx-1 h-4 w-px bg-slate-600" aria-hidden="true" />
      <template v-if="canEdit">
        <button type="button" class="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50" :disabled="bulkWorking" @click="bulkSetShown(true)">Show in app</button>
        <button type="button" class="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50" :disabled="bulkWorking" @click="bulkSetShown(false)">Hide from app</button>
      </template>
      <button v-if="canDelete" type="button" class="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50" :disabled="bulkWorking" @click="toDelete = selected">Delete</button>
      <LoaderCircle v-if="bulkWorking" class="h-4 w-4 animate-spin" aria-label="Saving" />
    </div>

    <!-- The list -->
    <div v-if="loadError" class="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <span class="min-w-0 flex-1">{{ loadError }}</span>
      <button type="button" class="font-semibold underline underline-offset-2" @click="load">Try again</button>
    </div>
    <div v-else-if="loading && !products.length" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      Loading products...
    </div>
    <div v-else-if="!products.length" class="rounded-xl border border-slate-200 bg-white p-10 text-center">
      <ShoppingBag class="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
      <h2 class="mt-2 text-base font-semibold text-slate-900">{{ hasFilter ? 'No products match' : 'No products yet' }}</h2>
      <p class="mt-1 text-sm text-slate-500">
        {{ hasFilter ? 'Try other filters, or clear them to see every product.' : 'Products arrive from the POS menu sync, or add one here.' }}
      </p>
      <button v-if="hasFilter" type="button" class="mt-3 text-sm font-semibold text-emerald-800 hover:underline" @click="clearFilters">Clear filters</button>
    </div>

    <div v-else class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" :aria-busy="loading">
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-100 text-left text-sm font-medium text-slate-600">
              <th scope="col" class="w-10 px-3 py-3">
                <input type="checkbox" class="h-4 w-4 accent-slate-800" :checked="allOnPageSelected" aria-label="Select all products on this page" @change="toggleAllOnPage" />
              </th>
              <th scope="col" class="min-w-[16rem] px-3 py-3">Product</th>
              <th scope="col" class="min-w-[10rem] px-3 py-3">Modifier groups</th>
              <th scope="col" class="px-3 py-3 text-right">Price</th>
              <th scope="col" class="px-3 py-3">Status</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3">Show in app</th>
              <th scope="col" class="w-24 px-3 py-3"><span class="sr-only">Actions</span></th>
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
                <input type="checkbox" class="h-4 w-4 align-middle accent-slate-800" :checked="selectedIds.includes(product.id)" :aria-label="`Select ${product.name}`" @change="toggleRow(product.id)" />
              </td>
              <td class="px-3 py-3">
                <div class="flex items-center gap-3">
                  <img v-if="product.image_url" :src="product.image_url" alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />
                  <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400" title="No picture">
                    <ImageOff class="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div class="min-w-0">
                    <NuxtLink :to="editPath(product)" class="block truncate rounded font-medium text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                      {{ product.name }}
                    </NuxtLink>
                    <p class="truncate text-sm text-slate-500">
                      {{ categoryLine(product) || 'No category' }}<template v-if="product.sku"> · {{ product.sku }}</template>
                    </p>
                  </div>
                </div>
              </td>
              <td class="px-3 py-3">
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
              <td class="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-900">{{ money(product.price) }}</td>
              <td class="px-3 py-3">
                <span :class="[pill, product.is_active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-100 text-slate-600']">
                  <span class="h-1.5 w-1.5 rounded-full" :class="product.is_active ? 'bg-emerald-500' : 'bg-slate-400'" aria-hidden="true" />
                  {{ product.is_active ? 'Active' : 'Inactive' }}
                </span>
              </td>
              <td class="px-3 py-3">
                <div class="flex items-center gap-2">
                  <Switch
                    :checked="!!product.is_store_outlet"
                    :disabled="!canEdit || !!switching[product.id]"
                    class="data-[state=checked]:bg-emerald-600 data-[state=unchecked]:bg-slate-300"
                    :aria-label="`Show ${product.name} in the app`"
                    @update:checked="(value: boolean) => setShown(product, value)"
                  />
                  <span class="text-xs font-medium" :class="product.is_store_outlet ? 'text-slate-700' : 'text-slate-500'">
                    {{ product.is_store_outlet ? 'Shown' : 'Hidden' }}
                  </span>
                </div>
              </td>
              <td class="px-3 py-3">
                <div class="flex items-center justify-end gap-1">
                  <NuxtLink
                    :to="editPath(product)"
                    class="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    :aria-label="`Edit ${product.name}`"
                    title="Edit"
                  >
                    <Pencil class="h-4 w-4" aria-hidden="true" />
                  </NuxtLink>
                  <DropdownMenu v-if="canDelete">
                    <DropdownMenuTrigger
                      class="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      :aria-label="`More actions for ${product.name}`"
                    >
                      <Ellipsis class="h-4 w-4" aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem class="cursor-pointer text-red-600 focus:text-red-700" @select="toDelete = [product]">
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
            This removes {{ toDelete.length === 1 ? 'it' : 'them' }} from the menu and from this admin, and cannot be undone here.
            An item that still exists on the POS comes back with the next POS menu sync: to keep it off the app, turn Show in app off instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">Cancel</AlertDialogCancel>
          <button
            type="button"
            class="inline-flex h-10 items-center justify-center rounded-md bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:opacity-60"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? 'Deleting...' : 'Delete' }}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
