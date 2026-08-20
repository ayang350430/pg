<script setup>
import { RouterLink, useRoute } from 'vue-router'

defineProps({
  items: { type: Array, required: true },
})

const route = useRoute()
</script>

<template>
  <aside class="side-nav">
    <RouterLink
      v-for="item in items"
      :key="item.name"
      :to="item.path"
      class="side-nav__item"
      :class="{ 'side-nav__item--active': route.name === item.name }"
    >
      <span class="side-nav__icon">{{ item.icon }}</span>
      <span>{{ item.label }}</span>
    </RouterLink>
  </aside>
</template>

<style scoped lang="scss">
.side-nav {
  display: none;
  width: var(--sidebar-w);
  padding: 16px 12px;
  border-right: 1px solid var(--border);
  flex-shrink: 0;

  &__item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-size: 14px;
    margin-bottom: 4px;
    transition: all 0.2s;

    &:hover {
      background: var(--bg-elevated);
      color: var(--text-primary);
    }

    &--active {
      background: rgba(0, 210, 106, 0.12);
      color: var(--accent);
      font-weight: 600;
    }
  }

  &__icon {
    font-size: 18px;
  }
}

@media (min-width: 768px) {
  .side-nav {
    display: block;
  }
}
</style>
