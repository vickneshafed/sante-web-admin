<script setup lang="ts">
// Every voucher a customer holds, across all customers: who has what, and whether they used it.
import WalletTable from '@/components/custom/crm/WalletTable.vue'

const config = useRuntimeConfig()
useSeoMeta({ title: `${config.public.appName} | CRM - Customer Vouchers` })
</script>

<template>
  <div class="min-h-full w-full p-4 pb-16 sm:p-6 lg:p-8">
    <PageHeader />
    <WalletTable class="mt-5" />
  </div>
</template>
