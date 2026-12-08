<template>
  <div class="min-h-full w-full p-4 sm:p-6 lg:p-8">
    <PageHeader class="mb-6">
      <NuxtLink to="/product/vouchers/creation" class="btn-primary">
        <Icon name="mdi:plus" class="text-lg" /> Add a voucher
      </NuxtLink>
    </PageHeader>

    <div class="w-full sm:w-80">
      <input class="block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] placeholder:text-slate-500 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/40" aria-label="Search vouchers" placeholder="Search vouchers" />
    </div>

    <!-- Table -->
    <div class="mt-6 border border-gray-100 rounded-xl overflow-hidden shadow-sm">
      <table class="w-full text-sm">
        <thead class="bg-gray-50 border-b border-gray-100">
          <tr>
            <th class="px-4 py-3 text-left font-semibold text-gray-600">Voucher Name</th>
            <th class="px-4 py-3 text-left font-semibold text-gray-600">Description</th>
            <th class="px-4 py-3 text-left font-semibold text-gray-600">Points Cost</th>
            <th class="px-4 py-3 text-left font-semibold text-gray-600">Discount</th>
            <th class="px-4 py-3 text-right font-semibold text-gray-600">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="voucher in vouchers" :key="voucher.id" class="hover:bg-gray-50 transition-colors border-b border-gray-50">
            <td class="px-4 py-3 font-medium text-gray-800">{{ voucher.name }}</td>
            <td class="px-4 py-3 text-gray-500 max-w-[250px] truncate">{{ voucher.description }}</td>
            <td class="px-4 py-3">
              <span class="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-md text-xs font-bold inline-block border border-yellow-200">
                {{ voucher.points_required || voucher.redeem_value || '—' }} pts
              </span>
            </td>
            <td class="px-4 py-3 text-gray-600 font-medium">
               RM {{ voucher.redeem_value || voucher.discount_value || '—' }}
            </td>
            <td class="px-4 py-3 text-right">
              <button class="text-red-500 hover:bg-red-50 hover:text-red-600 px-3 py-1 rounded-md text-sm transition-colors" @click="deleteVoucher(voucher.id)">
                <Icon name="mdi:trash-can-outline" class="text-lg mr-1" /> Delete
              </button>
            </td>
          </tr>
          <tr v-if="vouchers.length === 0 && !loading">
            <td colspan="5" class="h-32 text-center text-gray-500">
              No vouchers yet. Press "Add a voucher" to make one.
            </td>
          </tr>
          <tr v-if="loading">
            <td colspan="5" class="h-32 text-center text-gray-500">
              Loading vouchers...
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useToast } from '@/components/ui/toast/use-toast'

const { toast } = useToast()
const { token } = useAuth()
const config = useRuntimeConfig()
const { me, getMe } = useUsers()
const vouchers = ref([])
const loading = ref(true)

const fetchVouchers = async () => {
  loading.value = true
  try {
    await getMe()
    const businessId = me.value?.business_id
    if (!businessId) {
      console.error('No business_id found for user')
      loading.value = false
      return
    }
    const response = await $fetch(`${config.public.apiUrl}/api/admin/vouchers/${businessId}`, {
      headers: { Authorization: token.value }
    })
    vouchers.value = response.vouchers || []
  } catch (error) {
    console.error('Failed to fetch vouchers', error)
  } finally {
    loading.value = false
  }
}

const deleteVoucher = async (id) => {
  if (!confirm('Are you sure you want to delete this voucher?')) return
  try {
    const businessId = me.value?.business_id
    await $fetch(`${config.public.apiUrl}/api/admin/vouchers/${businessId}/${id}`, {
      method: 'DELETE',
      headers: { Authorization: token.value }
    })
    toast({ title: 'Success', description: 'Voucher deleted successfully.' })
    fetchVouchers()
  } catch (error) {
    toast({ title: 'Error', description: 'Failed to delete voucher.', variant: 'destructive' })
  }
}

onMounted(() => {
  fetchVouchers()
})
</script>
