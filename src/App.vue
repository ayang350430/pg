<script setup>
import { RouterView } from 'vue-router'
import AuthNotice from '@/components/AuthNotice.vue'
import RegisterSuccessModal from '@/components/RegisterSuccessModal.vue'
import AppInstallModal from '@/components/AppInstallModal.vue'
</script>

<template>
  <RouterView />
  <AuthNotice />
  <RegisterSuccessModal />
  <AppInstallModal />
</template>
