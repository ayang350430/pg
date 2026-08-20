<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, RouterView } from 'vue-router'
import PartnershipBottomNav from '@/components/PartnershipBottomNav.vue'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'

const route = useRoute()
const partnershipConfig = usePartnershipConfigStore()

const showBottomNav = computed(() => route.name !== 'PartnershipRules')

onMounted(() => {
  partnershipConfig.fetchConfig(true)
})
</script>

<template>
  <div
    class="partnership-layout"
    :class="{ 'partnership-layout--no-nav': !showBottomNav }"
  >
    <RouterView />
    <PartnershipBottomNav v-if="showBottomNav" />
  </div>
</template>

<style scoped lang="scss">
.partnership-layout {
  min-height: 100%;
  padding-bottom: calc(var(--partner-nav-h, 56px) + env(safe-area-inset-bottom, 0px));

  &--no-nav {
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
}
</style>
