<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { buildSidebarSections, sidebarEntryFor } from '~/utils/sidebarMenu'
import { menuIcons as icons } from '~/utils/menuIcons'

const props = withDefaults(defineProps<{ collapsed?: boolean }>(), { collapsed: false })
const emit = defineEmits<{ close: []; expand: [] }>()

const route = useRoute()
const profileStore = useMyProfileStore()

// Worked out again when the profile changes, so the menu follows the permissions of whoever is signed in.
const sections = computed(() => buildSidebarSections((permission) => {
  try {
    return profileStore.checkPermission(permission)
  } catch {
    return false // the profile has not loaded yet
  }
}))

// The entry of the page being looked at; its group is open.
const current = computed(() => sidebarEntryFor(route.path, sections.value))
const openItem = ref<string | null>(null)
watch(current, (entry) => { openItem.value = entry?.sub ? entry.item.title : null }, { immediate: true })

function toggle(title: string) {
  // Collapsed to icons there is nowhere to list an item's pages: open the menu out with that item's pages showing.
  if (props.collapsed) {
    openItem.value = title
    emit('expand')
    return
  }
  openItem.value = openItem.value === title ? null : title
}

const onNavigate = () => emit('close')

const rowClass = 'flex w-full items-center gap-2.5 min-h-[44px] px-5 py-2 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600'
const activeClass = 'bg-emerald-50 text-emerald-900'
const idleClass = 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
</script>

<script lang="ts">
export default { name: 'Sidebar' }
</script>

<template>
  <nav
    aria-label="Main menu"
    class="flex h-full flex-col border-r border-slate-200 bg-white transition-[width] duration-200 motion-reduce:transition-none"
    :class="props.collapsed ? 'w-[70px]' : 'w-[256px]'"
  >
    <div class="flex-1 overflow-y-auto pb-4 pt-1.5">
      <template v-for="(section, sectionIndex) in sections" :key="section.title ?? 'top'">
        <hr v-if="sectionIndex > 0" class="mt-1.5 border-slate-200" :class="props.collapsed ? 'mx-3 mb-1.5' : ''" />
        <p
          v-if="section.title && !props.collapsed"
          class="px-5 pb-1.5 pt-[18px] text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          {{ section.title }}
        </p>

        <template v-for="item in section.items" :key="item.title">
          <!-- A group of pages -->
          <Collapsible v-if="item.submenu" :open="openItem === item.title && !props.collapsed" @update:open="toggle(item.title)">
            <CollapsibleTrigger
              :class="[rowClass, current?.item.title === item.title ? (props.collapsed ? activeClass : 'text-emerald-900') : idleClass, props.collapsed ? 'justify-center px-0' : '']"
              :title="props.collapsed ? item.title : undefined"
              :aria-label="props.collapsed ? item.title : undefined"
            >
              <component
                :is="icons[item.icon]"
                class="h-5 w-5 shrink-0"
                :class="current?.item.title === item.title ? 'text-emerald-700' : 'text-slate-500'"
                aria-hidden="true"
              />
              <span v-show="!props.collapsed" class="flex-1 text-left">{{ item.title }}</span>
              <ChevronRight
                v-if="!props.collapsed"
                class="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none"
                :class="openItem === item.title ? 'rotate-90' : ''"
                aria-hidden="true"
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <NuxtLink
                v-for="sub in item.submenu"
                :key="sub.title"
                :to="sub.path"
                :class="[rowClass, 'pl-12', current?.sub?.path === sub.path ? activeClass : idleClass]"
                :aria-current="current?.sub?.path === sub.path ? 'page' : undefined"
                @click="onNavigate"
              >
                <component
                  :is="icons[sub.icon]"
                  class="h-5 w-5 shrink-0"
                  :class="current?.sub?.path === sub.path ? 'text-emerald-700' : 'text-slate-500'"
                  aria-hidden="true"
                />
                <span class="min-w-0 flex-1">{{ sub.title }}</span>
              </NuxtLink>
            </CollapsibleContent>
          </Collapsible>

          <!-- A single page -->
          <NuxtLink
            v-else
            :to="item.path"
            :class="[rowClass, current?.item.title === item.title ? activeClass : idleClass, props.collapsed ? 'justify-center px-0' : '']"
            :aria-current="current?.item.title === item.title ? 'page' : undefined"
            :title="props.collapsed ? item.title : undefined"
            :aria-label="props.collapsed ? item.title : undefined"
            @click="onNavigate"
          >
            <component
              :is="icons[item.icon]"
              class="h-5 w-5 shrink-0"
              :class="current?.item.title === item.title ? 'text-emerald-700' : 'text-slate-500'"
              aria-hidden="true"
            />
            <span v-show="!props.collapsed" class="min-w-0 flex-1">{{ item.title }}</span>
          </NuxtLink>
        </template>
      </template>
    </div>
  </nav>
</template>
