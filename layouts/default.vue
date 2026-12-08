<script setup lang="ts">
import { Menu } from 'lucide-vue-next'
import { Sheet, SheetContent, SheetTrigger } from '~/components/ui/sheet'
import { Button } from '~/components/ui/button'
import Sidebar from '@/layouts/Sidebar.vue'
import AppBar from '@/layouts/AppBar.vue'
import AccountMenu from '~/components/custom/shell/AccountMenu.vue'
import { useUsers } from '@/composables/useUsers'
import { useMyProfileStore } from '@/stores/UserStore'
import type { User } from '@/types/user'

const { getMe, me } = useUsers()
const { setMyProfile } = useMyProfileStore()
const isSidebarCollapsed = ref(false)
const isLoading = ref(true)
// The phone menu closes when a page is picked from it.
const isMobileNavOpen = ref(false)

onMounted(async () => {
  try {
    await getMe()
    setMyProfile(me.value as User)
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div v-if="isLoading" class="flex h-screen items-center justify-center bg-white">
    <div class="flex flex-col items-center gap-2">
      <Icon name="svg-spinners:ring-resize" class="h-8 w-8 animate-spin text-primary" />
      <span class="text-gray-600">Loading...</span>
    </div>
  </div>
  <div v-else class="min-h-screen bg-slate-50">
    <!-- Computer: the bar across the top, the menu down the left -->
    <AppBar
      class="fixed inset-x-0 top-0 z-40 hidden lg:flex"
      :collapsed="isSidebarCollapsed"
      @toggle-collapse="isSidebarCollapsed = !isSidebarCollapsed"
    />
    <div class="fixed bottom-0 left-0 top-16 z-30 hidden lg:block">
      <Sidebar :collapsed="isSidebarCollapsed" @expand="isSidebarCollapsed = false" />
    </div>

    <!-- Phone: a bar with the menu button and the logo; the menu slides in -->
    <div class="fixed inset-x-0 top-0 z-40 flex h-14 items-center border-b border-slate-200 bg-white px-2 lg:hidden">
      <Sheet v-model:open="isMobileNavOpen">
        <SheetTrigger as-child>
          <Button variant="ghost" size="icon" class="h-11 w-11 rounded-lg text-slate-700 [&_svg]:size-6" aria-label="Open menu">
            <Menu aria-hidden="true" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" class="w-[256px] p-0 pt-10">
          <Sidebar @close="isMobileNavOpen = false" />
        </SheetContent>
      </Sheet>
      <img src="/images/sante_logo.png" alt="Santé" class="pointer-events-none absolute left-1/2 h-7 w-auto -translate-x-1/2" />
      <div class="ml-auto"><AccountMenu /></div>
    </div>

    <!-- The page. min-w-0: a wide table scrolls inside its own box and does not push the page sideways. -->
    <main
      class="min-h-screen min-w-0 pt-14 transition-[margin] duration-200 motion-reduce:transition-none lg:pt-16"
      :class="isSidebarCollapsed ? 'lg:ml-[70px]' : 'lg:ml-[256px]'"
    >
      <slot />
    </main>
  </div>
</template>
