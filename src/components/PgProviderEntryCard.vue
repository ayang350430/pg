<script setup>
import { useI18n } from 'vue-i18n'
import PgDotLogo from '@/components/PgDotLogo.vue'

defineProps({
  sceneSrc: {
    type: String,
    default: '/static/home/pg-entry-scene.png?v=2',
  },
})

const emit = defineEmits(['enter'])
const { t } = useI18n()
</script>

<template>
  <button type="button" class="pg-entry" @click="emit('enter')">
    <img :src="sceneSrc" alt="" class="pg-entry__scene" aria-hidden="true" />

    <div class="pg-entry__left">
      <span class="pg-entry__badge">{{ t('home.recommended') }}</span>

      <div class="pg-entry__copy">
        <div class="pg-entry__brand">
          <PgDotLogo class="pg-entry__logo" :height="20" />
          <h3 class="pg-entry__title">PG{{ t('home.catSlots') }}</h3>
          <p class="pg-entry__subtitle">{{ t('home.pgSlotSubtitle') }}</p>
        </div>
        <span class="pg-entry__cta">{{ t('home.enterGame') }}</span>
      </div>
    </div>
  </button>
</template>

<style scoped lang="scss">
.pg-entry {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 657 / 222;
  min-height: 110px;
  max-height: 128px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  text-align: left;
  cursor: pointer;
  background: var(--bg-card);
  box-shadow: var(--shadow);
  transition: transform 0.16s ease;

  &:active {
    transform: scale(0.992);
  }

  &__scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 58% center;
    pointer-events: none;
    user-select: none;
  }

  &__left {
    position: absolute;
    inset: 0 auto 0 0;
    z-index: 2;
    width: 42%;
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--bg-card) 96%, transparent) 0%,
      color-mix(in srgb, var(--bg-card) 84%, transparent) 72%,
      transparent 100%
    );
    pointer-events: none;
  }

  &__badge {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 3;
    padding: 2px 9px 3px;
    border-radius: 9px 0 8px 0;
    background: linear-gradient(135deg, #ff9a52 0%, #ef5028 100%);
    color: #fff;
    font-size: 10px;
    font-weight: 800;
    line-height: 1.2;
  }

  &__copy {
    position: absolute;
    z-index: 2;
    left: 14px;
    top: 24px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: calc(100% - 18px);
  }

  &__brand {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
  }

  &__logo {
    display: block;
    flex-shrink: 0;
    margin: 0;
    padding: 0;
  }

  &__title {
    margin: 4px 0 0;
    padding: 0;
    font-size: 17px;
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: -0.02em;
    color: var(--text-primary);
  }

  &__subtitle {
    margin: 1px 0 0;
    font-size: 9px;
    font-weight: 500;
    color: var(--text-muted);
    letter-spacing: 0.16em;
    line-height: 1.3;
    text-transform: uppercase;
  }

  &__cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 10px;
    padding: 7px 24px;
    border-radius: 999px;
    background: linear-gradient(90deg, #cbb8ff 0%, #a98ef2 40%, #8568dc 100%);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    white-space: nowrap;
    box-shadow:
      0 4px 10px rgba(123, 97, 199, 0.34),
      inset 0 1px 0 rgba(255, 255, 255, 0.36);
    pointer-events: auto;
  }
}
</style>
