<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { brandAssets } from '@/data/brandAssets'

defineProps({
  variant: {
    type: String,
    default: 'wordmark',
    validator: (v) => ['wordmark', 'icon'].includes(v),
  },
  height: {
    type: [Number, String],
    default: 28,
  },
})

const { t } = useI18n()
const imgFailed = ref(false)

function sizePx(height) {
  return typeof height === 'number' ? `${height}px` : height
}
</script>

<template>
  <span
    class="brand-logo"
    :class="`brand-logo--${variant}`"
    role="img"
    :aria-label="t('brand')"
    :style="{ '--logo-h': sizePx(height) }"
  >
    <img
      v-if="variant === 'wordmark' && !imgFailed"
      :src="brandAssets.wordmark"
      alt=""
      class="brand-logo__wordmark"
      decoding="async"
      @error="imgFailed = true"
    />
    <template v-else>
      <img
        v-if="!imgFailed"
        :src="brandAssets.icon"
        alt=""
        class="brand-logo__mark"
        decoding="async"
        @error="imgFailed = true"
      />
      <svg
        v-else
        class="brand-logo__mark brand-logo__mark--fallback"
        viewBox="0 0 64 64"
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="16" fill="#7b61c7" />
        <circle cx="22" cy="20" r="9" fill="#1a1528" />
        <circle cx="42" cy="20" r="9" fill="#1a1528" />
        <ellipse cx="32" cy="36" rx="16" ry="15" fill="#f4f1ea" />
        <ellipse cx="32" cy="38" rx="9" ry="8" fill="#1a1528" />
        <circle cx="26" cy="32" r="3" fill="#1a1528" />
        <circle cx="38" cy="32" r="3" fill="#1a1528" />
        <ellipse cx="32" cy="40" rx="3.2" ry="2.2" fill="#c45c7a" />
      </svg>
    </template>
  </span>
</template>

<style scoped lang="scss">
.brand-logo {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
  flex-shrink: 0;
  height: var(--logo-h, 28px);

  &--wordmark {
    height: var(--logo-h, 28px);
  }

  &__wordmark {
    height: 100%;
    width: auto;
    max-width: min(260px, 70vw);
    object-fit: contain;
    object-position: left center;
    display: block;
  }

  &__mark {
    height: 100%;
    width: var(--logo-h, 28px);
    object-fit: cover;
    border-radius: 28%;
    flex-shrink: 0;
    display: block;
    box-shadow: 0 1px 4px rgba(91, 69, 168, 0.22);
  }
}
</style>
