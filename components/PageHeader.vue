<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { buildSidebarSections, sidebarEntryFor } from '~/utils/sidebarMenu'

// The top of every page: where it sits in the menu, its title, one line about it, and its actions on the right.
// A page that is in the menu needs no props: its name and its line come from the menu, so the header, the sidebar and
// Home always say the same words. A page about one record, or a form, gives its own `title`; with `back` the last
// menu name becomes a link to the list it came from.
const props = defineProps<{
  title?: string
  subtitle?: string
  /** The last breadcrumb. Left out, it is the title of a page that gave one. */
  leaf?: string
  back?: string
}>()

const route = useRoute()
// Every page is named here whoever is looking: what they may open is the menu's job.
const entry = computed(() => sidebarEntryFor(route.path, buildSidebarSections(() => true, true)))
const trail = computed(() => (entry.value ? [entry.value.item.title, ...(entry.value.sub ? [entry.value.sub.title] : [])] : []))
const heading = computed(() => props.title ?? trail.value[trail.value.length - 1] ?? '')
const line = computed(() => props.subtitle ?? (props.title ? '' : (entry.value?.sub ?? entry.value?.item)?.hint ?? ''))
// A page with its own title sits one step under its menu entry.
const last = computed(() => props.leaf ?? (props.title && props.title !== trail.value[trail.value.length - 1] ? props.title : ''))
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div class="min-w-0">
      <!-- A breadcrumb of one name would only repeat the title under it. -->
      <nav v-if="trail.length + (last ? 1 : 0) > 1" aria-label="Breadcrumb" class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
        <template v-for="(name, index) in trail" :key="name + index">
          <ChevronRight v-if="index > 0" class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <NuxtLink
            v-if="index === trail.length - 1 && last && props.back"
            :to="props.back"
            class="rounded font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >{{ name }}</NuxtLink>
          <span
            v-else
            class="font-medium"
            :class="index === trail.length - 1 && !last ? 'text-slate-900' : 'text-slate-600'"
            :aria-current="index === trail.length - 1 && !last ? 'page' : undefined"
          >{{ name }}</span>
        </template>
        <template v-if="last">
          <ChevronRight class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span class="min-w-0 truncate font-medium text-slate-900" aria-current="page">{{ last }}</span>
        </template>
      </nav>
      <h1 class="mt-1 truncate text-2xl font-bold text-slate-900 sm:text-[1.75rem] sm:leading-9">{{ heading }}</h1>
      <p v-if="line" class="mt-0.5 max-w-3xl text-[15px] text-slate-600">{{ line }}</p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </div>
</template>
