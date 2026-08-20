<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useGameStore } from '@/stores'
import { activityFieldStrict, activityVisibleForLocale } from '@/composables/useActivityI18n'
import { directImageUrl, gameImageUrl } from '@/utils/media'
import { openCustomerSupport } from '@/composables/useSupport'

const router = useRouter()
const { t, locale } = useI18n()
const auth = useAuthStore()
const gameStore = useGameStore()

const activeTab = ref('all')
const imageRetry = ref(new Map())
const now = ref(Date.now())
let countdownTimer = null

const TABS = [
  { id: 'all', labelKey: 'events.tabAll', icon: 'gift' },
  { id: 'agent', labelKey: 'events.tabAgent', icon: 'users' },
  { id: 'pending', labelKey: 'events.tabPending', icon: 'list' },
]

const countdown = computed(() => {
  const end = new Date(now.value)
  end.setHours(24, 0, 0, 0)
  let diff = end.getTime() - now.value
  if (diff < 0) diff = 0
  const h = String(Math.floor(diff / 3600000)).padStart(2, '0')
  const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0')
  const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0')
  return { h, m, s }
})

const visibleActivities = computed(() => {
  const list = gameStore.activities || []
  return list.filter((item) => activityVisibleForLocale(item, locale.value))
})

const filteredActivities = computed(() => {
  const list = visibleActivities.value
  if (activeTab.value === 'agent') {
    return list.filter((item) => item.category === 'agent')
  }
  if (activeTab.value === 'pending') return []
  return list
})

const activityCount = computed(() => filteredActivities.value.length)

function activityImage(item) {
  return item.image || ''
}

function activityImageSrc(item) {
  const raw = activityImage(item)
  const stage = imageRetry.value.get(item.id) ?? 0
  return stage === 0 ? directImageUrl(raw) : gameImageUrl(raw)
}

function onImageError(item, event) {
  const img = event?.target
  const raw = activityImage(item)
  if (!img || !raw) return
  const stage = imageRetry.value.get(item.id) ?? 0
  if (stage === 0) {
    imageRetry.value = new Map(imageRetry.value).set(item.id, 1)
    img.src = gameImageUrl(raw)
  }
}

function titleLabel(item) {
  return activityFieldStrict(item, 'title', locale.value) || t('events.title')
}

function openActivity(item) {
  const custom = String(item.linkPath || '').trim()
  if (/^https?:\/\//i.test(custom)) {
    window.open(custom, '_blank', 'noopener,noreferrer')
    return
  }
  router.push(custom || `/events/${item.id}`)
}

async function refreshList() {
  imageRetry.value = new Map()
  await gameStore.fetchActivities(locale.value)
}

function go(path) {
  router.push(path)
}

watch(locale, () => {
  gameStore.fetchActivities(locale.value)
})

onMounted(async () => {
  await gameStore.fetchActivities(locale.value)
  countdownTimer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer)
})
</script>

<template>
  <div class="events-hub">
    <header class="events-hub__hero">
      <div class="events-hub__hero-bg" aria-hidden="true" />
      <span class="events-hub__hero-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M12 3.5l1.35 4.4 4.65 1.1-4.65 1.1L12 14.5l-1.35-4.4-4.65-1.1 4.65-1.1L12 3.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M18.2 15.2l.55 1.8 1.85.55-1.85.55-.55 1.8-.55-1.8-1.85-.55 1.85-.55.55-1.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
      </span>
      <h1 class="events-hub__hero-title">{{ t('events.title') }}</h1>
      <p class="events-hub__hero-sub">{{ t('events.subtitle') }}</p>
    </header>

    <section class="events-hub__mission">
      <div class="events-hub__mission-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="4" y="5" width="16" height="15" rx="2.5" stroke="currentColor" stroke-width="1.6" />
          <path d="M8 3.5v3M16 3.5v3M4 10h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </div>
      <div class="events-hub__mission-body">
        <div class="events-hub__mission-top">
          <strong>{{ t('events.dailyMission') }}</strong>
          <span class="events-hub__mission-countdown">
            {{ t('events.countdown') }}
            <em>{{ countdown.h }}</em>{{ t('events.hour') }}
            <em>{{ countdown.m }}</em>{{ t('events.minute') }}
            <em>{{ countdown.s }}</em>{{ t('events.second') }}
          </span>
        </div>
        <p class="events-hub__mission-pool">
          {{ t('events.prizePoolHint') }}
        </p>
      </div>
    </section>

    <div class="events-hub__toolbar">
      <div class="events-hub__tabs">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="events-hub__tab"
          :class="{ 'events-hub__tab--active': activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <span class="events-hub__tab-icon" aria-hidden="true">
            <svg v-if="tab.icon === 'gift'" viewBox="0 0 24 24" fill="none">
              <path d="M4.5 11h15v8.25a1.75 1.75 0 0 1-1.75 1.75H6.25A1.75 1.75 0 0 1 4.5 19.25V11z" stroke="currentColor" stroke-width="1.6" />
              <path d="M3.5 8.25h17v2.75h-17V8.25zM12 8.25v13" stroke="currentColor" stroke-width="1.6" />
            </svg>
            <svg v-else-if="tab.icon === 'users'" viewBox="0 0 24 24" fill="none">
              <circle cx="9" cy="8" r="2.6" stroke="currentColor" stroke-width="1.6" />
              <path d="M4.5 18c1.2-2.4 2.9-3.6 4.5-3.6s3.3 1.2 4.5 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              <circle cx="16.5" cy="8.5" r="2.1" stroke="currentColor" stroke-width="1.6" />
              <path d="M15 14.2c1.5.2 2.8 1.2 3.8 3.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none">
              <path d="M6 7h12M6 12h12M6 17h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span>{{ t(tab.labelKey) }}</span>
        </button>
      </div>
      <button type="button" class="events-hub__refresh" @click="refreshList">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 12a8 8 0 0 1 13.7-5.7M20 12a8 8 0 0 1-13.7 5.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <path d="M16 6h4V2M8 18H4v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        {{ t('events.refresh') }}
      </button>
    </div>

    <p class="events-hub__count">
      {{ t('events.activityCount', { count: activityCount }) }}
    </p>

    <div class="events-hub__list">
      <button
        v-for="item in filteredActivities"
        :key="item.id"
        type="button"
        class="events-hub__card"
        @click="openActivity(item)"
      >
        <div class="events-hub__card-media">
          <img
            v-if="activityImage(item)"
            :src="activityImageSrc(item)"
            :alt="titleLabel(item)"
            class="events-hub__card-img"
            loading="lazy"
            decoding="async"
            @error="onImageError(item, $event)"
          />
          <div v-else class="events-hub__card-img events-hub__card-img--fallback" />
        </div>
      </button>

      <div v-if="activeTab === 'pending'" class="events-hub__empty">
        <p>{{ t('events.pendingEmpty') }}</p>
        <button type="button" class="events-hub__empty-btn" @click="openCustomerSupport(router)">
          {{ t('auth.onlineSupport') }}
        </button>
      </div>

      <div v-else-if="!filteredActivities.length" class="events-hub__empty">
        <p>{{ t('events.empty') }}</p>
        <button type="button" class="events-hub__empty-btn" @click="refreshList">
          {{ t('events.refresh') }}
        </button>
      </div>
    </div>

    <section class="events-hub__shortcuts">
      <button type="button" class="events-hub__shortcut" @click="go('/invite')">
        <span class="events-hub__shortcut-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            <path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07L13.3 18.76" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
        <span>{{ t('nav.invite') }}</span>
      </button>
      <button type="button" class="events-hub__shortcut" @click="go('/rebate')">
        <span class="events-hub__shortcut-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 3c3.5 4.2 6 7.3 6 10.2A6 6 0 1 1 6 13.2C6 10.3 8.5 7.2 12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
        </span>
        <span>{{ t('events.tabRebate') }}</span>
      </button>
      <button type="button" class="events-hub__shortcut" @click="go('/vip')">
        <span class="events-hub__shortcut-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M4.5 15.5l1.8-8 3.7 3.5L12 5.5l2 5.5 3.7-3.5 1.8 8H4.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M5.5 18.5h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
        <span>{{ t('nav.vip') }}</span>
      </button>
    </section>
  </div>
</template>

<style scoped lang="scss">
.events-hub {
  min-height: 100%;
  padding: 12px 14px calc(var(--bottom-nav-h) + 20px);
  background: var(--bg-secondary, #f7f7f7);

  &__hero {
    position: relative;
    text-align: center;
    padding: 24px 16px 20px;
    margin: -12px -14px 14px;
    overflow: hidden;
    background: var(--hero-dark);
  }

  &__hero-bg {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(circle at 22% 25%, var(--hero-glow-1), transparent 44%),
      radial-gradient(circle at 78% 80%, var(--hero-glow-2), transparent 42%);
    pointer-events: none;
  }

  &__hero-icon {
    position: relative;
    display: inline-flex;
    width: 44px;
    height: 44px;
    align-items: center;
    justify-content: center;
    margin-bottom: 10px;
    border-radius: 12px;
    color: var(--accent-gold);
    background: rgba(123, 97, 199, 0.14);
    border: 1px solid rgba(123, 97, 199, 0.35);

    svg { width: 24px; height: 24px; display: block; }
  }

  &__hero-title {
    position: relative;
    font-size: 22px;
    font-weight: 800;
    color: #fff;
    margin-bottom: 6px;
  }

  &__hero-sub {
    position: relative;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.72);
    line-height: 1.45;
  }

  &__mission {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px;
    margin-bottom: 12px;
    border-radius: 14px;
    background: var(--bg-card, #fff);
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__mission-icon {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.28);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);
    flex-shrink: 0;

    svg { width: 20px; height: 20px; display: block; }
  }

  &__mission-body { flex: 1; min-width: 0; }

  &__mission-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;

    strong {
      font-size: 14px;
      color: var(--text-primary, #1a1a1a);
    }
  }

  &__mission-countdown {
    font-size: 11px;
    color: var(--text-muted, #888);

    em {
      font-style: normal;
      color: var(--accent-gold);
      font-weight: 700;
      margin: 0 1px;
    }
  }

  &__mission-pool {
    margin: 0;
    font-size: 12px;
    color: var(--accent-muted);
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  &__tabs {
    flex: 1;
    display: flex;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
  }

  &__tab {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 12px;
    border-radius: 999px;
    border: 1px solid var(--border, #e5e5e5);
    background: var(--bg-card, #fff);
    font-size: 12px;
    color: var(--text-muted, #888);

    &--active {
      background: var(--accent-gradient-vertical);
      border-color: transparent;
      color: #fff;
      font-weight: 600;
      box-shadow: 0 2px 8px rgba(123, 97, 199, 0.28);
    }
  }

  &__tab-icon {
    width: 16px;
    height: 16px;
    display: grid;
    place-items: center;

    svg { width: 15px; height: 15px; display: block; }
  }

  &__refresh {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 9px 12px;
    border-radius: 12px;
    border: 1px solid var(--border, #e5e5e5);
    background: var(--bg-card, #fff);
    font-size: 11px;
    color: var(--text-secondary, #666);
  }

  &__count {
    margin: 0 0 12px;
    font-size: 12px;
    color: var(--text-muted, #888);
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__card {
    width: 100%;
    padding: 0;
    border: none;
    border-radius: 14px;
    background: transparent;
    overflow: hidden;
    text-align: left;

    &:active {
      transform: scale(0.99);
      opacity: 0.92;
    }
  }

  &__card-media {
    width: 100%;
    line-height: 0;
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  }

  &__card-img {
    width: 100%;
    height: auto;
    display: block;
    object-fit: contain;

    &--fallback {
      aspect-ratio: 2.2 / 1;
      background: linear-gradient(135deg, #2a2248, var(--accent));
    }
  }

  &__empty {
    text-align: center;
    padding: 36px 20px;
    border-radius: 14px;
    background: var(--bg-card, #fff);
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);

    p {
      font-size: 13px;
      color: var(--text-muted, #888);
      margin-bottom: 14px;
    }
  }

  &__empty-btn {
    padding: 10px 20px;
    border-radius: 10px;
    border: none;
    background: var(--accent-gradient-vertical);
    color: #fff;
    font-size: 13px;
    font-weight: 600;
  }

  &__shortcuts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-top: 14px;
  }

  &__shortcut {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 14px 8px;
    border-radius: 14px;
    background: var(--bg-card, #fff);
    font-size: 11px;
    color: var(--text-secondary, #666);
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__shortcut-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.25);
    color: var(--accent-gold);
    display: flex;
    align-items: center;
    justify-content: center;

    svg { width: 20px; height: 20px; display: block; }
  }
}
</style>
