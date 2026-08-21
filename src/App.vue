<script setup>
import { RouterView } from 'vue-router'
import AuthNotice from '@/components/AuthNotice.vue'
import RegisterSuccessModal from '@/components/RegisterSuccessModal.vue'
import AppInstallModal from '@/components/AppInstallModal.vue'
import AppToast from '@/components/AppToast.vue'
</script>

<template>
  <RouterView />
  <AuthNotice />
  <RegisterSuccessModal />
  <AppInstallModal />
  <AppToast />
</template>
