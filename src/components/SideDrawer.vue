<script setup>
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { openCustomerSupport } from '@/composables/useSupport'

import BrandLogo from '@/components/BrandLogo.vue'

defineProps({ open: Boolean })
const emit = defineEmits(['close'])

const router = useRouter()
const { t } = useI18n()

const menuItems = [
  { labelKey: 'drawer.telegram', action: 'telegram', image: '/static/images/jogos/fl11.png' },
  { labelKey: 'drawer.firstDeposit', route: '/cms/2', badge: '+20%', bg: '/static/images/jogos/fl1.png' },
  { labelKey: 'drawer.cashback', route: '/cms/3', badge: '+10%', bg: '/static/images/jogos/fl2.png' },
  { labelKey: 'drawer.invite', route: '/invite', image: '/static/images/jogos/fl22.png' },
  { labelKey: 'drawer.partner', route: '/cms/6', iconClass: 'icon-people' },
  { labelKey: 'drawer.vip', route: '/vip', iconClass: 'icon-dianzan' },
  { labelKey: 'drawer.notices', route: '/notices', iconClass: 'icon-service' },
]

function go(item) {
  emit('close')
  if (item.action === 'telegram') {
    openCustomerSupport(router)
    return
  }
  router.push(item.route)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="drawer">
      <div class="drawer__backdrop" @click="emit('close')" />
      <aside class="drawer__panel">
        <div class="drawer__head">
          <BrandLogo variant="wordmark" :height="42" />
          <button type="button" class="drawer__close" @click="emit('close')">
            <img src="/static/images/off.png" alt="close" />
          </button>
        </div>
        <nav class="drawer__menu">
          <button v-for="item in menuItems" :key="item.route || item.action" type="button" class="drawer__item" @click="go(item)">
            <img v-if="item.image" :src="item.image" class="drawer__item-icon" alt="" />
            <i v-else-if="item.iconClass" class="iconfont drawer__item-font" :class="item.iconClass" />
            <span class="drawer__item-text">{{ t(item.labelKey) }}</span>
            <span v-if="item.badge" class="drawer__badge">{{ item.badge }}</span>
          </button>
        </nav>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.drawer {
  position: fixed;
  inset: 0;
  z-index: 9999;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
  }

  &__panel {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    width: 280px;
    background: var(--bg-card);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    animation: slideIn 0.25s ease;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px;
    border-bottom: 1px solid var(--border);
  }

  &__logo {
    height: 36px;
    width: auto;
    object-fit: contain;
  }

  &__close img {
    width: 24px;
    height: 24px;
    opacity: 0.7;
  }

  &__menu {
    padding: 12px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 14px 16px;
    border-radius: 10px;
    background: var(--bg-elevated);
    font-size: 14px;
    color: var(--text-primary);
    text-align: left;
    transition: background 0.2s;

    &:hover { background: var(--bg-card); }
  }

  &__item-icon {
    width: 28px;
    height: 28px;
    object-fit: contain;
    flex-shrink: 0;
  }

  &__item-font {
    font-size: 22px;
    color: var(--text-muted);
    width: 28px;
    text-align: center;
  }

  &__item-text { flex: 1; }

  &__badge {
    background: linear-gradient(135deg, #4283d8, #d533ba);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 10px;
  }
}

@keyframes slideIn {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}
</style>
