<script setup lang="ts">
import { Icon } from '@iconify/vue'
import UserDetailsForm from '~/components/custom/user/user-administrator/UserDetailsForm.vue'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import { ref, reactive } from 'vue'
import { useToast } from '@/components/ui/toast/use-toast'
import type { User } from '@/types/user'
const config = useRuntimeConfig();

useSeoMeta({
    title: config.public.appName + " | User - Create Role",
    description: "Create a new role to manage user permissions",
});

const { createUser } = useUsers()
const isLoading = ref(false)
const showSuccessDialog = ref(false)

const user = ref<User>({} as User)

onMounted(async () => {
})

const cancel = () => {
    navigateTo('/user/user-administration')
}

const { toast } = useToast()

const handleCreateUser = async (data: any) => {
    const userData: User = { ...data }
    const { role_id, password } = data
    
    isLoading.value = true

    try {
        await new Promise(resolve => setTimeout(resolve, 500))
        
        const result = await createUser({
            first_name: userData.first_name,
            surname: userData.surname,
            email: userData.email,
            phone: userData.phone,
            address: userData.address,
            identification_no: userData.identification_no,
            role_id: role_id,
            business_id: userData.business_id,
            outlet_id: userData.outlet_id,
            password: password,
        })
        
        showSuccessDialog.value = true
    } catch (error: any) {
        toast({
            title: 'Error',
            description: error.data?.message ?? 'Failed to create user account',
            variant: 'destructive',
        })
    } finally {
        isLoading.value = false
    }
}

const handleDialogClose = () => {
    showSuccessDialog.value = false
    navigateTo('/user/user-administration')
}
</script>
<template>
    <div class="min-h-full w-full p-4 sm:p-6 lg:p-8">
        <Dialog :open="showSuccessDialog" @update:open="showSuccessDialog = $event">
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Success!</DialogTitle>
                    <DialogDescription>
                        User {{ user.first_name }} has been created successfully.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button class="btn-primary" @click="handleDialogClose">
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        <form @submit.prevent="handleCreateUser" class="space-y-6">
            <PageHeader class="mb-6" title="Add a user" back="/user/user-administration" />
            <div class="app-card p-4 sm:p-6">
                <UserDetailsForm 
                    mode="create"
                    :is-loading="isLoading"
                    :user="user"
                    @submit="handleCreateUser"
                    @cancel="cancel"
                />
            </div>
        </form>
    </div>
</template>