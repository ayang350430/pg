<script setup>
defineProps({
  title: { type: String, default: 'Coming Soon' },
})
</script>

<template>
  <div class="placeholder">
    <span class="placeholder__icon">🚧</span>
    <h2>{{ title }}</h2>
    <p class="text-muted">即将上线</p>
  </div>
</template>

<style scoped lang="scss">
.placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 50vh;
  gap: 8px;

  &__icon {
    font-size: 48px;
  }

  h2 {
    font-size: 20px;
  }
}
</style>
