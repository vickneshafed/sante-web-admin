<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { buildSidebarSections, sidebarTrail } from '~/utils/sidebarMenu'

// The top of every page: where it sits in the menu, its title, one line about it, and its actions on the right.
// The breadcrumb is read from the menu itself. A page about one record names it in `leaf`; `back` then links the
// last menu name to its list.
const props = defineProps<{
  title: string
  subtitle?: string
  leaf?: string
  back?: string
}>()

const route = useRoute()
// Every page is named here whoever is looking: what they may open is the menu's job.
const trail = computed(() => sidebarTrail(route.path, buildSidebarSections(() => true)))
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div class="min-w-0">
      <nav v-if="trail.length" aria-label="Breadcrumb" class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
        <template v-for="(name, index) in trail" :key="name + index">
          <ChevronRight v-if="index > 0" class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <NuxtLink
            v-if="index === trail.length - 1 && props.leaf && props.back"
            :to="props.back"
            class="rounded font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >{{ name }}</NuxtLink>
          <span
            v-else
            class="font-medium"
            :class="index === trail.length - 1 && !props.leaf ? 'text-slate-900' : 'text-slate-500'"
            :aria-current="index === trail.length - 1 && !props.leaf ? 'page' : undefined"
          >{{ name }}</span>
        </template>
        <template v-if="props.leaf">
          <ChevronRight class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span class="min-w-0 truncate font-medium text-slate-900" aria-current="page">{{ props.leaf }}</span>
        </template>
      </nav>
      <h1 class="mt-1 truncate text-xl font-bold text-slate-900 sm:text-2xl">{{ props.title }}</h1>
      <p v-if="props.subtitle" class="text-sm text-slate-500">{{ props.subtitle }}</p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </div>
</template>
