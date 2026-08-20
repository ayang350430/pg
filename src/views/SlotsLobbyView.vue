<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import { useAuthStore, useWalletStore } from '@/stores'
import { requireAuth } from '@/composables/useAuthModal'
import { gameDisplayName } from '@/composables/useLocale'
import { useGameImageLoader } from '@/composables/useGameImageLoader'
import { providers as fallbackProviders, PG_ONLY_PROVIDER_ID } from '@/data/homeData'
import { useDragScroll, sortProviders } from '@/composables/useDragScroll'
import EmptyState from '@/components/EmptyState.vue'
import LobbyPlatformIcon from '@/components/LobbyPlatformIcon.vue'
import { getGamesCache, isGamesCacheFresh, setGamesCache } from '@/utils/gamesCache'

const FAVORITES_KEY = 'pg_favorite_games'
const EAGER_IMAGE_COUNT = 6
const PAGE_SIZE = 30

const LOBBY_TYPES = ['all', 'popular', 'jackpot', 'latest', 'recommend']

const router = useRouter()
const route = useRoute()
const { locale, t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()
const enteringGameId = ref('')

const providersRef = ref(null)
const typeMenuRef = ref(null)
useDragScroll(providersRef)

const {
  hasImageError,
  isImageLoaded,
  resetImageState,
  gameCoverSrc,
  onGameImgError,
  gameCoverFallback,
  gameCoverLoading,
  onImgLoad,
  onImageStart,
  preloadGameImages,
} = useGameImageLoader()

const providers = ref([...sortProviders(fallbackProviders.filter((p) => p.id === PG_ONLY_PROVIDER_ID))])
const games = ref([])
const loading = ref(true)

const activeProvider = ref(PG_ONLY_PROVIDER_ID)
const activeCategory = ref('all')
const searchQuery = ref('')
const debouncedSearch = ref('')
const favorites = ref([])
const typeMenuOpen = ref(false)
const visibleCount = ref(PAGE_SIZE)
const loadMoreRef = ref(null)
let searchTimer = null
let loadGamesSeq = 0
let loadMoreObserver = null

const typeOptions = computed(() =>
  LOBBY_TYPES.map((id) => ({
    id,
    label: t(`lobby.type${id.charAt(0).toUpperCase()}${id.slice(1)}`),
  })),
)

const activeTypeLabel = computed(() => {
  const opt = typeOptions.value.find((o) => o.id === activeCategory.value)
  return opt?.label || t('lobby.typeAll')
})

const platformTabs = computed(() =>
  providers.value.map((p) => ({
    id: p.id,
    label: `${p.label}${t('lobby.slotsSuffix')}`,
    brand: p.label,
    kind: 'provider',
    color: p.color,
  })),
)

const providerMap = computed(() => new Map(providers.value.map((p) => [p.id, p])))

const filteredGames = computed(() => {
  let list = games.value.filter((g) => g.provider === PG_ONLY_PROVIDER_ID)
  if (activeProvider.value === 'favorites') {
    const set = new Set(favorites.value)
    list = list.filter((g) => set.has(g.id))
  }
  const q = debouncedSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter((g) => gameDisplayName(g, locale.value).toLowerCase().includes(q))
  }
  return list
})

const displayedGames = computed(() => filteredGames.value.slice(0, visibleCount.value))

const hasMoreGames = computed(() => visibleCount.value < filteredGames.value.length)

function providerLabel(id) {
  const p = providerMap.value.get(id)
  return p ? `${p.label}${t('lobby.slotsSuffix')}` : id.toUpperCase()
}

function gameMultiplier(game) {
  const seed = String(game.id).split('').reduce((s, c) => s + c.charCodeAt(0), 0)
  const list = ['10万倍', '2.5万倍', '16800倍', '4900倍', '1000倍', '12000倍', '2600倍', '6000倍']
  return list[seed % list.length]
}

const COVER_TONES = ['var(--accent)', '#e67e22', '#27ae60', '#2980b9', '#8e44ad', '#c0392b', '#16a085', '#d35400']

function gameCoverTone(game) {
  const raw = String(game?.color || '').trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return raw
  const seed = String(game?.id || game?.name || 'g').split('').reduce((s, c) => s + c.charCodeAt(0), 0)
  return COVER_TONES[seed % COVER_TONES.length]
}

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    favorites.value = raw ? JSON.parse(raw) : []
  } catch {
    favorites.value = []
  }
}

function toggleFavorite(gameId) {
  const set = new Set(favorites.value)
  if (set.has(gameId)) set.delete(gameId)
  else set.add(gameId)
  favorites.value = [...set]
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites.value))
}

function isFavorite(gameId) {
  return favorites.value.includes(gameId)
}

async function loadMeta() {
  const pRes = await api.getProviders().catch(() => ({ data: [] }))
  if (pRes.data?.length) {
    providers.value = sortProviders(
      pRes.data.filter((p) => p.id === PG_ONLY_PROVIDER_ID),
    )
  }
}

function applyCategoryFilter(list, cat) {
  if (cat === 'jackpot') return list.filter((g) => g.hot)
  if (cat === 'latest') return [...list].reverse()
  if (cat === 'recommend') {
    const hot = list.filter((g) => g.hot)
    const rest = list.filter((g) => !g.hot)
    return [...hot, ...rest]
  }
  return list
}

function buildGamesParams() {
  const params = { provider: PG_ONLY_PROVIDER_ID }

  const cat = activeCategory.value
  if (cat === 'popular') {
    params.category = 'popular'
  } else if (!LOBBY_TYPES.includes(cat) || ['jackpot', 'latest', 'recommend'].includes(cat)) {
    params.category = 'slots'
  } else if (cat !== 'all') {
    params.category = cat
  }
  return { params, cat }
}

function finalizeGamesList(list, cat) {
  if (['jackpot', 'latest', 'recommend'].includes(cat)) {
    return applyCategoryFilter(list, cat)
  }
  return list
}

async function loadGames() {
  const seq = ++loadGamesSeq
  visibleCount.value = PAGE_SIZE
  const { params, cat } = buildGamesParams()

  const cached = getGamesCache(params)
  if (cached) {
    const list = finalizeGamesList(cached, cat)
    games.value = list
    loading.value = false
    resetImageState()
    preloadGameImages(list, EAGER_IMAGE_COUNT)
    if (isGamesCacheFresh(params)) return
  } else {
    loading.value = true
  }

  try {
    const res = await api.getGames(params)
    if (seq !== loadGamesSeq) return

    const raw = res.data || []
    setGamesCache(params, raw)
    const list = finalizeGamesList(raw, cat)
    games.value = list
    resetImageState()
    preloadGameImages(list, EAGER_IMAGE_COUNT)
  } catch {
    if (seq !== loadGamesSeq) return
    if (!cached) games.value = []
  } finally {
    if (seq === loadGamesSeq) loading.value = false
  }
}

function loadMoreGames() {
  if (!hasMoreGames.value || loading.value) return
  visibleCount.value = Math.min(visibleCount.value + PAGE_SIZE, filteredGames.value.length)
}

function bindLoadMoreObserver() {
  loadMoreObserver?.disconnect()
  const el = loadMoreRef.value
  if (!el) return
  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMoreGames()
    },
    { root: null, rootMargin: '240px 0px', threshold: 0 },
  )
  loadMoreObserver.observe(el)
}

function selectProvider(id) {
  activeProvider.value = id
}

function selectCategory(id) {
  activeCategory.value = id
  typeMenuOpen.value = false
}

function openGame(game) {
  if (!game?.id || enteringGameId.value) return
  requireAuth(auth.isLoggedIn, () => {
    enteringGameId.value = game.id
    router.push(`/play/${game.id}`).catch(() => {
      enteringGameId.value = ''
    })
  })
}

function back() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}

function onDocClick(event) {
  if (!typeMenuRef.value?.contains(event.target)) {
    typeMenuOpen.value = false
  }
}

watch(searchQuery, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value
    visibleCount.value = PAGE_SIZE
  }, 250)
})

watch(debouncedSearch, () => {
  visibleCount.value = PAGE_SIZE
})

watch([activeProvider, activeCategory], loadGames)

watch(
  () => route.query,
  (q) => {
    if (q.category) activeCategory.value = String(q.category)
    activeProvider.value = PG_ONLY_PROVIDER_ID
  },
  { immediate: true },
)

onMounted(async () => {
  loadFavorites()
  document.addEventListener('click', onDocClick)
  await loadMeta()
  if (!games.value.length) await loadGames()
  bindLoadMoreObserver()
})

watch(loadMoreRef, () => bindLoadMoreObserver())

onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  clearTimeout(searchTimer)
  loadMoreObserver?.disconnect()
  enteringGameId.value = ''
})
</script>

<template>
  <div class="slots-lobby">
    <div class="slots-lobby__head">
      <header class="slots-lobby__header">
        <button type="button" class="slots-lobby__back" aria-label="back" @click="back">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <h1 class="slots-lobby__title">{{ t('lobby.title') }}</h1>
        <span class="slots-lobby__header-spacer" aria-hidden="true" />
      </header>

      <div v-if="platformTabs.length > 1" ref="providersRef" class="slots-lobby__platforms slots-lobby__drag-scroll">
      <button
        v-for="tab in platformTabs"
        :key="tab.id"
        type="button"
        class="slots-lobby__platform"
        :class="{ 'slots-lobby__platform--active': activeProvider === tab.id }"
        @click="selectProvider(tab.id)"
      >
        <LobbyPlatformIcon
          :kind="tab.kind"
          :provider-id="tab.id"
          :color="tab.color"
          :label="tab.brand || ''"
        />
        <span class="slots-lobby__platform-label">{{ tab.label }}</span>
      </button>
    </div>

    <div class="slots-lobby__toolbar">
      <div ref="typeMenuRef" class="slots-lobby__select" :class="{ 'slots-lobby__select--open': typeMenuOpen }">
        <button type="button" class="slots-lobby__select-btn" @click.stop="typeMenuOpen = !typeMenuOpen">
          <span class="slots-lobby__select-prefix">{{ t('lobby.typeLabel') }}</span>
          <span class="slots-lobby__select-value">{{ activeTypeLabel }}</span>
          <svg class="slots-lobby__select-arrow" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" stroke-width="1.2" fill="none" />
          </svg>
        </button>
        <ul v-if="typeMenuOpen" class="slots-lobby__select-menu">
          <li
            v-for="opt in typeOptions"
            :key="opt.id"
            class="slots-lobby__select-item"
            :class="{ 'slots-lobby__select-item--active': activeCategory === opt.id }"
            @click="selectCategory(opt.id)"
          >
            <span>{{ opt.label }}</span>
            <svg v-if="activeCategory === opt.id" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12l5 5L20 7" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </li>
        </ul>
      </div>

      <label class="slots-lobby__search">
        <input
          v-model="searchQuery"
          type="search"
          :placeholder="t('lobby.searchPlaceholder')"
        />
        <svg class="slots-lobby__search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
          <path d="M20 20l-3-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </label>
    </div>
    </div>

    <div class="slots-lobby__body">
      <div v-if="loading" class="slots-lobby__loading">{{ t('common.loading') }}</div>

      <div v-else class="slots-lobby__grid">
        <div
          v-for="(game, index) in displayedGames"
          :key="game.id"
          role="button"
          tabindex="0"
          class="slots-lobby__game"
          @click="openGame(game)"
          @keydown.enter="openGame(game)"
        >
          <div
            class="slots-lobby__cover"
            :class="{ 'slots-lobby__cover--fallback': gameCoverFallback(game) }"
          >
            <div
              v-if="gameCoverLoading(game) && index < EAGER_IMAGE_COUNT + 6"
              class="slots-lobby__skeleton"
              aria-hidden="true"
            />
            <img
              v-if="game.image && !hasImageError(game.id)"
              :src="gameCoverSrc(game)"
              :alt="gameDisplayName(game, locale)"
              class="slots-lobby__img"
              :class="{ 'slots-lobby__img--loaded': isImageLoaded(game.id) }"
              :loading="index < EAGER_IMAGE_COUNT ? 'eager' : 'lazy'"
              :fetchpriority="index < 3 ? 'high' : 'auto'"
              decoding="async"
              @loadstart="onImageStart(game, $event)"
              @load="onImgLoad(game.id)"
              @error="onGameImgError(game, $event)"
            />
            <div
              v-if="gameCoverFallback(game)"
              class="slots-lobby__fallback"
              :style="{ '--cover-tone': gameCoverTone(game) }"
              aria-hidden="true"
            >
              <img
                src="/static/home/game-cover-placeholder.svg"
                alt=""
                class="slots-lobby__fallback-art"
                draggable="false"
              />
            </div>
            <span v-if="game.hot" class="slots-lobby__badge slots-lobby__badge--hot">HOT</span>
            <span class="slots-lobby__multiplier">{{ gameMultiplier(game) }}</span>
            <span class="slots-lobby__badge slots-lobby__badge--provider">{{ providerLabel(game.provider) }}</span>
            <button
              type="button"
              class="slots-lobby__fav"
              :class="{ 'slots-lobby__fav--on': isFavorite(game.id) }"
              :aria-label="t('lobby.favorites')"
              @click.stop="toggleFavorite(game.id)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  :fill="isFavorite(game.id) ? 'currentColor' : 'none'"
                  :stroke="isFavorite(game.id) ? 'none' : 'currentColor'"
                  stroke-width="2"
                  d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                />
              </svg>
            </button>
          </div>
          <span class="slots-lobby__name">{{ gameDisplayName(game, locale) }}</span>
        </div>
      </div>

      <div
        v-if="!loading && hasMoreGames"
        ref="loadMoreRef"
        class="slots-lobby__load-more"
        aria-hidden="true"
      />

      <p v-if="!loading && hasMoreGames" class="slots-lobby__loading slots-lobby__loading--inline">
        {{ t('common.loading') }}
      </p>

      <EmptyState v-if="!loading && !filteredGames.length" variant="game" :text="t('games.empty')" />
    </div>

    <div v-if="enteringGameId" class="slots-lobby__entering" aria-live="polite">
      <div class="slots-lobby__entering-card">{{ t('common.loading') }}</div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.slots-lobby {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  max-height: 100dvh;
  background: var(--bg-secondary);
  box-sizing: border-box;
  overflow: hidden;
  padding-bottom: env(safe-area-inset-bottom, 0px);

  &__head {
    flex-shrink: 0;
    z-index: 20;
    background: var(--bg-secondary);
  }

  &__header {
    display: grid;
    grid-template-columns: 40px 1fr 40px;
    align-items: center;
    padding: 10px 12px;
    background:
      linear-gradient(180deg, color-mix(in srgb, var(--bg-card) 90%, var(--accent-soft-bg)) 0%, var(--bg-card) 100%);
    border-bottom: 1px solid rgba(123, 97, 199, 0.12);
  }

  &__title {
    margin: 0;
    font-size: 16px;
    font-weight: 800;
    text-align: center;
    color: var(--text-primary);
    letter-spacing: 0.02em;
  }

  &__back {
    color: var(--text-primary);
    padding: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: transparent;
    cursor: pointer;
  }

  &__header-spacer {
    width: 40px;
  }

  &__platforms {
    display: flex;
    gap: 8px;
    padding: 12px 12px 10px;
    overflow-x: auto;
    background:
      radial-gradient(90% 80% at 0% 0%, rgba(245, 208, 96, 0.14) 0%, transparent 55%),
      linear-gradient(180deg, var(--bg-card) 0%, color-mix(in srgb, var(--bg-card) 90%, var(--accent-soft-bg-2)) 100%);
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__drag-scroll {
    cursor: grab;
    user-select: none;

    &.is-drag-scroll {
      cursor: grabbing;
    }
  }

  &__platform {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    width: 78px;
    min-height: 96px;
    padding: 10px 4px 8px;
    border: 1px solid rgba(0, 0, 0, 0.06);
    border-radius: 16px;
    background: linear-gradient(180deg, #fff 0%, color-mix(in srgb, var(--bg-card) 92%, var(--accent-soft-bg-2)) 100%);
    cursor: pointer;
    box-sizing: border-box;
    overflow: hidden;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
    transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, transform 0.15s ease;

    &:active {
      transform: scale(0.97);
    }

    &--active {
      border-color: var(--accent-hover);
      background: linear-gradient(180deg, var(--accent-soft-bg-3) 0%, var(--accent-soft-bg-2) 100%);
      box-shadow: 0 0 0 1px rgba(123, 97, 199, 0.4), 0 4px 14px rgba(123, 97, 199, 0.16);

      .slots-lobby__platform-label {
        color: var(--accent-muted);
        font-weight: 700;
      }
    }
  }

  &__platform-label {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    font-size: 10px;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.25;
    overflow: hidden;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    word-break: break-word;
    overflow-wrap: anywhere;
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 10px;
    background: var(--bg-card);
    border-bottom: 1px solid var(--border);
  }

  &__select {
    position: relative;
    flex-shrink: 0;

    &--static {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--bg-card);
      padding: 0 8px;
      height: 34px;
      display: flex;
      align-items: center;
      gap: 4px;
      cursor: default;
    }

    &--open .slots-lobby__select-btn {
      border-color: var(--accent-hover);
    }
  }

  &__select-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 34px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg-card);
    cursor: pointer;
    white-space: nowrap;
  }

  &__select-prefix {
    font-size: 12px;
    color: var(--text-muted);
  }

  &__select-value {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary);
  }

  &__select-arrow {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  &__select-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 60;
    min-width: 140px;
    margin: 0;
    padding: 6px 0;
    list-style: none;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
  }

  &__select-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    font-size: 13px;
    color: var(--text-primary);
    cursor: pointer;

    &:hover {
      background: var(--bg-elevated);
    }

    &--active {
      color: #c8952c;
      font-weight: 600;
    }
  }

  &__select-item--line {
    align-items: flex-start;
  }

  &__line-option {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    strong {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }

    small {
      font-size: 10px;
      color: var(--text-muted);
      font-weight: 400;
    }
  }

  &__select--line &__select-menu {
    min-width: 168px;
  }

  &__search {
    flex: 1;
    min-width: 0;
    position: relative;
    display: flex;
    align-items: center;
    height: 34px;
    border: 1px solid var(--border);
    border-radius: 17px;
    background: var(--bg-card);
    padding: 0 32px 0 12px;

    input {
      width: 100%;
      border: none;
      background: transparent;
      font-size: 12px;
      outline: none;
      color: var(--text-primary);

      &::placeholder {
        color: var(--text-muted);
      }
    }
  }

  &__search-icon {
    position: absolute;
    right: 10px;
    color: var(--text-muted);
  }

  &__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    margin-top: 8px;
    background: var(--bg-card);
    border-radius: 16px 16px 0 0;
    padding-top: 12px;
    padding-bottom: 16px;
  }

  &__loading {
    text-align: center;
    padding: 40px 16px;
    color: var(--text-muted);
    font-size: 14px;

    &--inline {
      padding: 12px 16px 20px;
      font-size: 12px;
    }
  }

  &__entering {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: grid;
    place-items: center;
    background: rgba(15, 12, 28, 0.45);
    backdrop-filter: blur(2px);
  }

  &__entering-card {
    min-width: 140px;
    padding: 14px 18px;
    border-radius: 12px;
    background: #fff;
    color: var(--text-primary);
    font-size: 14px;
    text-align: center;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.18);
  }

  &__load-more {
    height: 1px;
    margin: 0;
    pointer-events: none;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px 10px;
    padding: 0 12px 16px;
  }

  &__game {
    min-width: 0;
    width: 100%;
    overflow: hidden;
    border: none;
    background: transparent;
    padding: 0;
    text-align: center;
    cursor: pointer;
    content-visibility: auto;
    contain-intrinsic-size: 140px 180px;
  }

  &__cover {
    position: relative;
    aspect-ratio: 3 / 4;
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg-elevated);
    border: 1px solid rgba(0, 0, 0, 0.05);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.5) inset,
      0 3px 10px rgba(0, 0, 0, 0.08);

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.2) 0%, transparent 42%);
    }

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 42%;
      z-index: 2;
      pointer-events: none;
      background: linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.42));
    }

    &--fallback {
      border-color: rgba(123, 97, 199, 0.2);
    }
  }

  &__skeleton {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(120deg, transparent 25%, rgba(255, 255, 255, 0.45) 50%, transparent 75%),
      linear-gradient(160deg, var(--accent-soft-bg) 0%, var(--bg-elevated) 55%, var(--accent-soft-bg-2) 100%);
    background-size: 200% 100%, 100% 100%;
    animation: lobby-shimmer 1.2s ease-in-out infinite;
    z-index: 1;
    pointer-events: none;
  }

  &__img {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.25s ease;

    &--loaded {
      opacity: 1;
    }
  }

  &__fallback {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    background:
      radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--cover-tone, var(--accent)) 22%, #fff) 0%, transparent 58%),
      linear-gradient(160deg, var(--accent-soft-bg) 0%, color-mix(in srgb, var(--cover-tone, var(--accent)) 14%, var(--accent-soft-bg-2)) 100%);
  }

  &__fallback-art {
    width: 36%;
    height: 36%;
    object-fit: contain;
    display: block;
    opacity: 0.78;
  }

  &__badge {
    position: absolute;
    z-index: 2;
    font-size: 9px;
    font-weight: 700;
    line-height: 1;
    padding: 3px 5px;
    border-radius: 4px;

    &--hot {
      top: 5px;
      left: 5px;
      background: #ff4757;
      color: #fff;
    }

    &--provider {
      left: 5px;
      bottom: 5px;
      background: rgba(0, 0, 0, 0.55);
      color: #fff;
      font-weight: 500;
      font-size: 8px;
      max-width: calc(100% - 30px);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__multiplier {
    position: absolute;
    top: 5px;
    right: 5px;
    z-index: 2;
    font-size: 10px;
    font-weight: 800;
    color: var(--accent-light, #9b7fe8);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
    line-height: 1.1;
    max-width: 46%;
    text-align: right;
  }

  &__fav {
    position: absolute;
    top: 22px;
    right: 5px;
    z-index: 3;
    width: 22px;
    height: 22px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.88);
    color: #ccc;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;

    &--on {
      color: #e74c3c;
      background: rgba(255, 255, 255, 0.95);
    }
  }

  &__name {
    display: block;
    margin-top: 6px;
    font-size: 11px;
    font-weight: 500;
    color: var(--text-primary);
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@keyframes lobby-spin {
  to { transform: rotate(360deg); }
}

@keyframes lobby-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
</style>
