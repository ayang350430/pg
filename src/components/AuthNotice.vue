<script setup>
import { authNotice, clearAuthNotice } from '@/composables/useAuthNotice'
</script>

<template>
  <Transition name="auth-notice">
    <div v-if="authNotice" class="auth-notice" role="alert">
      <span>{{ authNotice }}</span>
      <button type="button" class="auth-notice__close" aria-label="关闭" @click="clearAuthNotice">×</button>
    </div>
  </Transition>
</template>

<style scoped lang="scss">
.auth-notice {
  position: fixed;
  left: 50%;
  bottom: calc(var(--bottom-nav-h, 64px) + 12px);
  transform: translateX(-50%);
  z-index: 9999;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(420px, calc(100vw - 32px));
  padding: 12px 14px 12px 16px;
  border-radius: 12px;
  background: rgba(15, 17, 23, 0.94);
  border: 1px solid rgba(248, 113, 113, 0.35);
  color: #fecaca;
  font-size: 13px;
  line-height: 1.45;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(8px);

  &__close {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    color: #fca5a5;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;

    &:hover {
      background: rgba(255, 255, 255, 0.14);
    }
  }
}

.admin-shell .auth-notice {
  bottom: auto;
  top: 20px;
  color: var(--adm-danger, #f87171);
  background: var(--adm-card, #fff);
  border-color: rgba(248, 113, 113, 0.35);
  box-shadow: var(--adm-shadow, 0 8px 32px rgba(0, 0, 0, 0.2));

  .auth-notice__close {
    color: var(--adm-text-2, #94a3b8);
    background: var(--adm-perm-bg, rgba(0, 0, 0, 0.08));
  }
}

.auth-notice-enter-active,
.auth-notice-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.auth-notice-enter-from,
.auth-notice-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(8px);
}
</style>
