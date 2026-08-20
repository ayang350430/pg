<script setup>
import { ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { gameCoverImageSrc, nextGameImageStage } from '@/utils/media'

const props = defineProps({
  game: { type: Object, required: true },
})

const { t } = useI18n()
const imgFailed = ref(false)
const imgLoaded = ref(false)
const retryStage = ref(0)

const showImage = computed(() => props.game.image && !imgFailed.value)
const showLoading = computed(() => showImage.value && !imgLoaded.value && !imgFailed.value)
const showFallback = computed(() => !props.game.image || imgFailed.value)

const imageSrc = computed(() => {
  const raw = String(props.game.image || '')
  return gameCoverImageSrc(raw, retryStage.value)
})

function onImgLoad() {
  imgLoaded.value = true
}

function onImgError(e) {
  const raw = String(props.game.image || '')
  const next = nextGameImageStage(raw, retryStage.value)
  if (next >= 0) {
    retryStage.value = next
    e.target.src = gameCoverImageSrc(raw, next)
    return
  }
  imgFailed.value = true
}
</script>

<template>
  <div class="game-card">
    <RouterLink :to="`/play/${game.id}`" class="game-card__cover">
      <div v-if="showLoading" class="game-card__skeleton" aria-hidden="true" />
      <img
        v-if="showImage"
        :src="imageSrc"
        :alt="game.name"
        class="game-card__img"
        :class="{ 'game-card__img--loaded': imgLoaded }"
        loading="lazy"
        decoding="async"
        @load="onImgLoad"
        @error="onImgError"
      />
      <div v-if="showFallback" class="game-card__fallback" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="8" y="12" width="32" height="24" rx="4" stroke="currentColor" stroke-width="2" />
          <circle cx="18" cy="22" r="3" fill="currentColor" />
          <path d="M8 30l8-6 6 5 8-10 10 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <span v-if="game.hot" class="game-card__hot">HOT</span>
    </RouterLink>
    <div class="game-card__info">
      <h3 class="game-card__name">{{ game.name }}</h3>
      <span class="game-card__provider">{{ game.provider }}</span>
    </div>
    <RouterLink :to="`/play/${game.id}`" class="btn btn--primary btn--sm btn--block game-card__play">
      {{ t('games.play') }}
    </RouterLink>
  </div>
</template>

<style scoped lang="scss">
.game-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  transition: transform 0.2s, box-shadow 0.2s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow);
  }

  &__cover {
    display: block;
    height: 100px;
    position: relative;
    overflow: hidden;
    background: #f0f0f0;
  }

  &__skeleton {
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, #ececec 25%, #f5f5f5 50%, #ececec 75%);
    background-size: 200% 100%;
    animation: game-shimmer 1.2s ease-in-out infinite;
    z-index: 1;
    pointer-events: none;
  }

  &__fallback {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(145deg, #ececec, #f5f5f5);
    color: rgba(0, 0, 0, 0.15);

    svg {
      width: 42%;
      height: 42%;
    }
  }

  &__img {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.15;
    transition: opacity 0.2s ease;

    &--loaded {
      opacity: 1;
    }
  }

  &__hot {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 2;
    background: var(--danger);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
  }

  &__info {
    padding: 10px 12px 6px;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__provider {
    font-size: 11px;
    color: var(--text-muted);
  }

  &__play {
    margin: 0 12px 12px;
  }
}

@keyframes game-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
</style>
