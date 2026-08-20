<script setup>
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

const route = useRoute()
const { t } = useI18n()

/** 统一 24 视口描边图标（同 stroke / 同线帽） */
const tabs = [
  { name: 'Home', path: '/', labelKey: 'nav.jogo', icon: 'game' },
  { name: 'Invite', path: '/invite', labelKey: 'nav.invite', icon: 'gift' },
  { name: 'Events', path: '/events', labelKey: 'nav.events', icon: 'spark' },
  { name: 'Vip', path: '/vip', labelKey: 'nav.vip', icon: 'crown' },
  { name: 'Profile', path: '/profile', labelKey: 'nav.profile', icon: 'user' },
]

const profileExtra = new Set(['Profile', 'Settings', 'Notices', 'Account', 'Bind', 'PlayRecord', 'Rebate'])

function isActive(tab) {
  if (tab.name === 'Home') return route.name === 'Home' || route.name === 'GamePlay' || route.name === 'SlotsLobby'
  if (tab.name === 'Profile') return profileExtra.has(String(route.name))
  return route.name === tab.name
}
</script>

<template>
  <nav class="casino-nav" aria-label="主导航">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="tab.path"
      class="casino-nav__item"
      :class="{ 'casino-nav__item--active': isActive(tab) }"
    >
      <span class="casino-nav__icon" aria-hidden="true">
        <svg v-if="tab.icon === 'game'" viewBox="0 0 24 24" fill="none">
          <rect x="3.25" y="8.25" width="17.5" height="10.5" rx="2.75" stroke="currentColor" stroke-width="1.6" />
          <path d="M8 13.5h3M9.5 12v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          <circle cx="15.4" cy="12.6" r="0.95" fill="currentColor" />
          <circle cx="17.4" cy="14.6" r="0.95" fill="currentColor" />
        </svg>
        <svg v-else-if="tab.icon === 'gift'" viewBox="0 0 24 24" fill="none">
          <path d="M4.5 11h15v8.25a1.75 1.75 0 0 1-1.75 1.75H6.25A1.75 1.75 0 0 1 4.5 19.25V11z" stroke="currentColor" stroke-width="1.6" />
          <path d="M3.5 8.25h17v2.75h-17V8.25z" stroke="currentColor" stroke-width="1.6" />
          <path d="M12 8.25v13" stroke="currentColor" stroke-width="1.6" />
          <path d="M12 8.25c-1.9 0-3.4-1-3.4-2.25S10.2 4 12 5.9C13.8 4 15.4 4.75 15.4 6S13.9 8.25 12 8.25z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
        <svg v-else-if="tab.icon === 'spark'" viewBox="0 0 24 24" fill="none">
          <path d="M12 3.5l1.35 4.4 4.65 1.1-4.65 1.1L12 14.5l-1.35-4.4-4.65-1.1 4.65-1.1L12 3.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M18.2 15.2l.55 1.8 1.85.55-1.85.55-.55 1.8-.55-1.8-1.85-.55 1.85-.55.55-1.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
        <svg v-else-if="tab.icon === 'crown'" viewBox="0 0 24 24" fill="none">
          <path d="M4.5 15.5l1.8-8 3.7 3.5L12 5.5l1.999 5.5 3.7-3.5 1.8 8H4.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M5.5 18.5h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8" r="3.1" stroke="currentColor" stroke-width="1.6" />
          <path d="M5.8 19c1.5-3 3.8-4.5 6.2-4.5s4.7 1.5 6.2 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </span>
      <span class="casino-nav__label">{{ t(tab.labelKey) }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
.casino-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px));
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
    gap: 4px;
    color: var(--text-muted);
    padding-top: 6px;
    transition: color 0.15s ease;

    &--active {
      color: var(--accent-gold);

      .casino-nav__label {
        font-weight: 700;
      }
    }
  }

  &__icon {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;

    svg {
      width: 22px;
      height: 22px;
      display: block;
    }
  }

  &__label {
    font-size: 10px;
    font-weight: 550;
    letter-spacing: 0.02em;
    line-height: 1;
  }
}

@media (min-width: 768px) {
  .casino-nav {
    max-width: 480px;
    left: 50%;
    transform: translateX(-50%);
    border-radius: 12px 12px 0 0;
  }
}
</style>
