<script setup>
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

const route = useRoute()
const { t } = useI18n()

const tabs = [
  { name: 'PartnershipHall', path: '/partnership', labelKey: 'partnership.navHall', icon: 'home' },
  { name: 'PartnershipMembers', path: '/partnership/members', labelKey: 'partnership.navMembers', icon: 'members' },
]

function isActive(tab) {
  return route.name === tab.name
}
</script>

<template>
  <nav class="partner-nav" aria-label="合营导航">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="tab.path"
      class="partner-nav__item"
      :class="{ 'partner-nav__item--active': isActive(tab) }"
    >
      <span class="partner-nav__icon" aria-hidden="true">
        <svg v-if="tab.icon === 'home'" viewBox="0 0 24 24" fill="none">
          <path d="M4.5 10.5 12 4.5l7.5 6v9.75a1.25 1.25 0 0 1-1.25 1.25H5.75A1.25 1.25 0 0 1 4.5 20.25V10.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M9.5 21v-6.25a1.25 1.25 0 0 1 1.25-1.25h2.5a1.25 1.25 0 0 1 1.25 1.25V21" stroke="currentColor" stroke-width="1.6" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8.25" r="3.25" stroke="currentColor" stroke-width="1.6" />
          <path d="M5.75 19.25c1.45-2.85 3.65-4.25 6.25-4.25s4.8 1.4 6.25 4.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </span>
      <span class="partner-nav__label">{{ t(tab.labelKey) }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
.partner-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: calc(var(--partner-nav-h, 56px) + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--bg-card);
  border-top: 1px solid var(--border);
  display: flex;
  z-index: 100;
  box-sizing: border-box;

  &__item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    text-decoration: none;
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 600;
    transition: color 0.15s;

    &--active {
      color: var(--accent);
    }
  }

  &__icon {
    width: 22px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;

    svg {
      width: 22px;
      height: 22px;
    }
  }

  &__label {
    line-height: 1.1;
  }
}

@media (min-width: 768px) {
  .partner-nav {
    left: 50%;
    transform: translateX(-50%);
    max-width: 480px;
  }
}
</style>
