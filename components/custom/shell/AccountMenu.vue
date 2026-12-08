<script setup lang="ts">
import { ChevronDown, LogOut } from 'lucide-vue-next'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// Who is signed in, and the way out. In the top bar on a computer and on a phone.
const profileStore = useMyProfileStore()
const profile = computed(() => profileStore.myProfile)

const userName = computed(() => {
  const name = `${profile.value?.first_name || ''} ${profile.value?.surname || ''}`.trim()
  return !name || name === 'Super Admin Sante' ? 'Santé System Administrator' : name
})
const userEmail = computed(() => profile.value?.email || '')
const userRole = computed(() => profile.value?.GroupRole?.Role?.name || '')
const initials = computed(() => userName.value.split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join(''))

const handleLogout = async () => {
  try {
    const { signOut } = useAuth()
    await signOut({ redirect: false })
    await navigateTo('/login', { external: true })
  } catch (error) {
    console.error('Logout failed:', error)
  }
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      class="flex min-h-11 items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      aria-label="Your account"
    >
      <span class="flex size-8 items-center justify-center rounded-full bg-emerald-700 text-xs font-semibold text-white" aria-hidden="true">{{ initials }}</span>
      <span class="hidden min-w-0 text-left sm:block">
        <span class="block max-w-[14rem] truncate text-sm font-medium text-slate-900">{{ userName }}</span>
        <span v-if="userRole" class="block max-w-[14rem] truncate text-xs text-slate-500">{{ userRole }}</span>
      </span>
      <ChevronDown class="h-4 w-4 text-slate-400" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <div class="px-3 py-2">
        <p class="truncate text-sm font-semibold text-slate-900">{{ userName }}</p>
        <p class="truncate text-xs text-slate-500">{{ userEmail }}</p>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem class="cursor-pointer text-red-600 focus:text-red-700" @select="handleLogout">
        <LogOut class="mr-2 h-4 w-4" aria-hidden="true" />
        Logout
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
