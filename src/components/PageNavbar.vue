<script setup>
import { useRouter } from 'vue-router'

defineProps({
  title: { type: String, default: '' },
})

const router = useRouter()

function back() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}
</script>

<template>
  <header class="page-nav">
    <button type="button" class="page-nav__back" @click="back">
      <i class="iconfont icon-right page-nav__back-icon" />
    </button>
    <h1 class="page-nav__title">{{ title }}</h1>
    <div class="page-nav__right"><slot name="right" /></div>
  </header>
</template>

<style scoped lang="scss">
.page-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: var(--bg-card, #fff);
  border-bottom: 1px solid var(--border, #f0f0f0);
  position: sticky;
  top: 0;
  z-index: 50;
  min-height: var(--header-h);
  width: 100%;

  &__back {
    color: var(--text-primary, #333);
    padding: 4px;
    display: flex;
  }

  &__back-icon {
    display: inline-block;
    transform: rotate(180deg);
    font-size: 18px;
  }

  &__title {
    flex: 1;
    font-size: 17px;
    font-weight: 700;
    text-align: center;
    margin-right: 28px;
    color: var(--text-primary, #222);
    letter-spacing: 0.01em;
  }

  &__right {
    position: absolute;
    right: 12px;
  }
}
</style>
