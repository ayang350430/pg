<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import { gameCoverImageSrc, nextGameImageStage } from '@/utils/media'

const props = defineProps({
  /** 接口失败或为空时，用首页已加载的游戏生成展示数据 */
  fallbackGames: { type: Array, default: () => [] },
})

const { t } = useI18n()
const items = ref([])
const imageRetry = ref(new Map())

function maskUsername(seed) {
  const pool = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const first = pool[Math.abs(seed) % pool.length]
  const last = pool[Math.abs(seed * 17 + 3) % pool.length]
  return `${first}****${last}`
}

function buildFromGames(gameList, limit = 20) {
  const pool = (gameList || []).filter((g) => g?.image)
  if (!pool.length) return []

  const count = Math.min(limit, pool.length * 2)
  const wins = []
  for (let i = 0; i < count; i += 1) {
    const game = pool[i % pool.length]
    const seed = i * 131 + String(game.id).split('').reduce((s, c) => s + c.charCodeAt(0), 0)
    wins.push({
      id: `bw-${i}-${game.id}`,
      username: maskUsername(seed),
      amount: 1200 + (seed % 88000),
      gameId: game.id,
      gameName: game.name,
      gameImage: game.image,
    })
  }
  return wins
}

const displayItems = computed(() => {
  if (items.value.length) return items.value
  return buildFromGames(props.fallbackGames)
})

const loopItems = computed(() => {
  if (!displayItems.value.length) return []
  return [...displayItems.value, ...displayItems.value]
})

const duration = computed(() => `${Math.max(displayItems.value.length * 3.5, 28)}s`)

function thumbSrc(item) {
  const raw = String(item.gameImage || '').trim()
  const stage = imageRetry.value.get(item.id) ?? 0
  return gameCoverImageSrc(raw, stage)
}

function onThumbError(item, event) {
  const img = event?.target
  const raw = String(item.gameImage || '').trim()
  if (!img || !raw) return
  const stage = imageRetry.value.get(item.id) ?? 0
  const next = nextGameImageStage(raw, stage)
  if (next >= 0) {
    imageRetry.value = new Map(imageRetry.value).set(item.id, next)
    img.src = gameCoverImageSrc(raw, next)
  }
}

onMounted(async () => {
  try {
    const res = await api.getBigWins()
    items.value = res.data || []
  } catch {
    items.value = []
  }
})
</script>

<template>
  <section v-if="displayItems.length" class="big-winners">
    <div class="big-winners__head">
      <span class="big-winners__dot" aria-hidden="true" />
      <h3 class="big-winners__title">{{ t('home.bigWinners') }}</h3>
    </div>

    <div class="big-winners__viewport">
      <div
        class="big-winners__track"
        :style="{ '--marquee-duration': duration }"
      >
        <article
          v-for="(item, i) in loopItems"
          :key="`${item.id}-${i}`"
          class="big-winners__card"
        >
          <div class="big-winners__thumb">
            <img
              :src="thumbSrc(item)"
              :alt="item.gameName"
              loading="lazy"
              decoding="async"
              @error="onThumbError(item, $event)"
            />
          </div>
          <p class="big-winners__user">{{ item.username }}</p>
          <p class="big-winners__amount">U{{ item.amount.toLocaleString() }}</p>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.big-winners {
  margin: 4px 8px 4px;
  padding: 6px 0 4px;
  background: var(--bg-card);
  border-radius: 12px;
  box-shadow: var(--shadow);

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px 8px;
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    flex-shrink: 0;
  }

  &__title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
  }

  &__viewport {
    overflow: hidden;
    width: 100%;
    mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
  }

  &__track {
    display: flex;
    gap: 16px;
    width: max-content;
    padding: 0 14px;
    animation: big-winners-marquee var(--marquee-duration, 36s) linear infinite;
    will-change: transform;

    &:hover {
      animation-play-state: paused;
    }
  }

  &__card {
    flex-shrink: 0;
    width: 72px;
    text-align: center;
  }

  &__thumb {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    overflow: hidden;
    background: var(--bg-elevated);
    margin: 0 auto;
    border: 2px solid rgba(123, 97, 199, 0.35);
    box-shadow: 0 2px 8px rgba(123, 97, 199, 0.12);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }

  &__user {
    margin: 6px 0 0;
    font-size: 11px;
    color: var(--text-secondary);
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__amount {
    margin: 2px 0 0;
    font-size: 13px;
    font-weight: 700;
    color: #1a9b5c;
    line-height: 1.2;
  }
}

@keyframes big-winners-marquee {
  0% {
    transform: translateX(-50%);
  }
  100% {
    transform: translateX(0);
  }
}
</style>
