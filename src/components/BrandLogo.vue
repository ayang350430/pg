<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { brandAssets } from '@/data/brandAssets'

const props = defineProps({
  variant: {
    type: String,
    default: 'wordmark',
    validator: (v) => ['wordmark', 'icon'].includes(v),
  },
  height: {
    type: [Number, String],
    default: 26,
  },
})

const { t } = useI18n()
const wordmarkFailed = ref(false)
const iconFailed = ref(false)

const sizeStyle = {
  height: typeof props.height === 'number' ? `${props.height}px` : props.height,
}
</script>

<template>
  <span class="brand-logo" :class="`brand-logo--${variant}`" role="img" :aria-label="t('brand')">
    <template v-if="variant === 'wordmark'">
      <img
        v-if="!wordmarkFailed"
        :src="brandAssets.headerWordmark"
        :alt="t('brand')"
        class="brand-logo__img brand-logo__img--wordmark"
        :style="sizeStyle"
        decoding="async"
        @error="wordmarkFailed = true"
      />
      <svg
        v-else
        class="brand-logo__svg"
        :style="sizeStyle"
        viewBox="0 0 132 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="brandMarkBg" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop stop-color="#9b7fe8" />
            <stop offset="1" stop-color="#6b8ef0" />
          </linearGradient>
          <linearGradient id="brandBaxiText" x1="68" y1="6" x2="132" y2="22" gradientUnits="userSpaceOnUse">
            <stop stop-color="#8f75e8" />
            <stop offset="1" stop-color="#6b8ef0" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="28" height="28" rx="7" fill="url(#brandMarkBg)" />
        <text x="36" y="20" fill="#1a1528" font-size="17" font-weight="800" font-family="Inter, system-ui, sans-serif">PG</text>
        <text x="68" y="20" fill="url(#brandBaxiText)" font-size="17" font-weight="800" font-family="Inter, system-ui, sans-serif">BAXI</text>
      </svg>
    </template>

    <template v-else>
      <img
        v-if="!iconFailed"
        :src="brandAssets.icon"
        alt=""
        class="brand-logo__img brand-logo__img--icon"
        :style="{ ...sizeStyle, width: sizeStyle.height }"
        decoding="async"
        @error="iconFailed = true"
      />
      <svg
        v-else
        class="brand-logo__svg brand-logo__svg--icon"
        :style="{ ...sizeStyle, width: sizeStyle.height }"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="brandIconBgFallback" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop stop-color="#9b7fe8" />
            <stop offset="1" stop-color="#6b8ef0" />
          </linearGradient>
        </defs>
        <rect width="28" height="28" rx="7" fill="url(#brandIconBgFallback)" />
        <text x="14" y="19" text-anchor="middle" fill="#fff" font-size="11" font-weight="800" font-family="Inter, sans-serif">PG</text>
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

  &__svg {
    width: auto;
    display: block;

    &--icon {
      border-radius: 8px;
    }
  }

  &__img {
    display: block;
    object-fit: contain;

    &--wordmark {
      width: auto;
      max-width: min(168px, 46vw);
    }

    &--icon {
      border-radius: 8px;
    }
  }
}
</style>
