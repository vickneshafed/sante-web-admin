<script setup lang="ts">
import ApiLogView from '@/components/custom/logs/ApiLogView.vue'
import type { ApiLogSource } from '@/types/api_log'

// /logs/pos, /logs/payments and /logs/app are one screen with a different log.
const SOURCES: Record<string, ApiLogSource> = { pos: 'pos', payments: 'payment', app: 'app' }

definePageMeta({
  validate: (route) => ['pos', 'payments', 'app'].includes(String(route.params.source)),
})

const route = useRoute()
const source = computed(() => SOURCES[String(route.params.source)])
</script>

<template>
  <ApiLogView v-if="source" :source="source" />
</template>
