<script setup lang="ts">
import { PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import AccountMenu from '~/components/custom/shell/AccountMenu.vue'

const props = withDefaults(defineProps<{ collapsed?: boolean }>(), { collapsed: false })
const emit = defineEmits<{ 'toggle-collapse': [] }>()
</script>

<template>
  <header class="flex h-16 w-full items-center border-b border-slate-200 bg-white">
    <!-- Logo, as wide as the menu under it -->
    <div
      class="flex h-full shrink-0 items-center justify-center border-r border-slate-200 transition-[width] duration-200 motion-reduce:transition-none"
      :class="props.collapsed ? 'w-[70px]' : 'w-[256px] px-5'"
    >
      <NuxtLink to="/dashboard" aria-label="Santé Admin, go to the dashboard" class="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
        <img src="/images/sante_logo.png" alt="Santé" class="w-auto" :class="props.collapsed ? 'h-5' : 'h-9'" />
      </NuxtLink>
    </div>

    <div class="flex min-w-0 flex-1 items-center justify-between gap-4 pl-4 pr-6">
      <button
        type="button"
        class="flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        :aria-label="props.collapsed ? 'Open the menu out' : 'Collapse the menu to icons'"
        :title="props.collapsed ? 'Open the menu out' : 'Collapse the menu'"
        @click="emit('toggle-collapse')"
      >
        <component :is="props.collapsed ? PanelLeftOpen : PanelLeftClose" class="h-5 w-5" aria-hidden="true" />
      </button>
      <AccountMenu />
    </div>
  </header>
</template>
