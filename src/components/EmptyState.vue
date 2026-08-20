<script setup>
defineProps({
  text: { type: String, default: '' },
  /** default | invite | game */
  variant: { type: String, default: 'default' },
  actionLabel: { type: String, default: '' },
})

defineEmits(['action'])
</script>

<template>
  <div class="empty-state" :class="`empty-state--${variant}`">
    <div class="empty-state__art" aria-hidden="true">
      <!-- 邀请团队：礼盒 + 节点，对齐产品金 -->
      <svg v-if="variant === 'invite'" class="empty-state__svg" viewBox="0 0 160 120" fill="none">
        <ellipse cx="80" cy="104" rx="52" ry="8" fill="rgba(201,162,39,0.12)" />
        <rect x="48" y="46" width="64" height="44" rx="8" fill="var(--accent-soft-bg)" stroke="var(--accent)" stroke-width="2" />
        <path d="M48 60h64" stroke="var(--accent)" stroke-width="2" />
        <path d="M80 46v44" stroke="var(--accent)" stroke-width="2" />
        <path d="M80 46c-10 0-16-6-16-12s8-6 16 0c8-6 16-6 16 0s-6 12-16 12z" fill="#cbb8ff" stroke="var(--accent)" stroke-width="1.5" />
        <circle cx="36" cy="34" r="12" fill="#fff" stroke="var(--accent)" stroke-width="1.6" />
        <circle cx="124" cy="34" r="12" fill="#fff" stroke="var(--accent)" stroke-width="1.6" />
        <circle cx="36" cy="30" r="4" fill="var(--accent)" />
        <path d="M28 42c2-4 5-6 8-6s6 2 8 6" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" />
        <circle cx="124" cy="30" r="4" fill="var(--accent)" />
        <path d="M116 42c2-4 5-6 8-6s6 2 8 6" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" />
        <path d="M48 52L36 42M112 52l12-10" stroke="var(--accent-tier-2)" stroke-width="1.6" stroke-linecap="round" />
      </svg>

      <!-- 游戏空：简约摇杆 -->
      <svg v-else-if="variant === 'game'" class="empty-state__svg" viewBox="0 0 160 120" fill="none">
        <ellipse cx="80" cy="104" rx="48" ry="8" fill="rgba(201,162,39,0.12)" />
        <rect x="34" y="44" width="92" height="48" rx="16" fill="var(--accent-soft-bg)" stroke="var(--accent)" stroke-width="2" />
        <path d="M58 68h14M65 61v14" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="98" cy="62" r="4" fill="var(--accent)" />
        <circle cx="108" cy="72" r="4" fill="var(--accent)" />
      </svg>

      <!-- 默认/记录：沉稳折页，去蓝 -->
      <svg v-else class="empty-state__svg" viewBox="0 0 160 120" fill="none">
        <ellipse cx="80" cy="104" rx="50" ry="8" fill="rgba(201,162,39,0.12)" />
        <path d="M46 28h50l18 18v48a8 8 0 0 1-8 8H46a8 8 0 0 1-8-8V36a8 8 0 0 1 8-8z" fill="var(--accent-soft-bg)" stroke="var(--accent)" stroke-width="2" />
        <path d="M96 28v16h16" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />
        <path d="M56 58h40M56 70h30M56 82h24" stroke="var(--accent-tier-2)" stroke-width="2" stroke-linecap="round" />
        <circle cx="112" cy="78" r="16" fill="#fff" stroke="var(--accent)" stroke-width="2" />
        <circle cx="112" cy="78" r="8" stroke="var(--accent)" stroke-width="2" />
        <path d="M123 89l8 8" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" />
      </svg>
    </div>

    <p v-if="text" class="empty-state__text">{{ text }}</p>
    <button
      v-if="actionLabel"
      type="button"
      class="empty-state__action"
      @click="$emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 28px 16px 22px;
  text-align: center;
  background: var(--bg-card, #fff);
  border-radius: 14px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);

  &--invite {
    border: 1px solid rgba(123, 97, 199, 0.18);
    background: linear-gradient(180deg, var(--accent-soft-bg-3) 0%, #fff 70%);
  }

  &__art {
    width: min(168px, 58vw);
    margin-bottom: 12px;
  }

  &__svg {
    width: 100%;
    height: auto;
    display: block;
  }

  &__text {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: var(--text-muted, #999);
    max-width: 260px;
  }

  &__action {
    margin-top: 14px;
    padding: 10px 18px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    color: #fff;
    background: var(--accent-gradient-vertical);
    box-shadow: 0 2px 8px rgba(123, 97, 199, 0.28);
  }
}
</style>
