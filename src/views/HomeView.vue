<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import { useAuthStore, useWalletStore } from '@/stores'
import { openLogin, requireAuth } from '@/composables/useAuthModal'
import { bannerFieldStrict, bannerVisibleForLocale, pickI18nText } from '@/composables/useActivityI18n'
import SideDrawer from '@/components/SideDrawer.vue'
import AppDownloadBanner from '@/components/AppDownloadBanner.vue'
import { bannerImageUrl } from '@/utils/media'
import HomeUserPanel from '@/components/HomeUserPanel.vue'
import PgProviderEntryCard from '@/components/PgProviderEntryCard.vue'
import BrandLogo from '@/components/BrandLogo.vue'
import { homeBanners as fallbackBanners, PG_ONLY_PROVIDER_ID, providerBannerImages } from '@/data/homeData'

const router = useRouter()
const route = useRoute()
const { locale, t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()

const bannerIndex = ref(0)
const showDrawer = ref(false)
const announcement = ref({
  enabled: true,
  link: '/events',
  text: '',
  hotActivity: '',
  textI18n: {},
  hotActivityI18n: {},
})
let bannerTimer = null

const banners = ref([])

const displayBanners = computed(() =>
  banners.value
    .filter((banner) => bannerVisibleForLocale(banner, locale.value))
    .map((banner) => ({
      ...banner,
      title: bannerFieldStrict(banner, 'title', locale.value),
      subtitle: bannerFieldStrict(banner, 'subtitle', locale.value),
      image: bannerFieldStrict(banner, 'image', locale.value),
    }))
    .filter((b) => b.image),
)
/** bannerId -> 0 直链失败，1 代理失败 */
const bannerRetryStage = ref(new Map())

async function loadBanners() {
  try {
    const res = await api.getBanners()
    const fallbackById = new Map(fallbackBanners.map((b) => [b.id, b.image]))
    const list = (res.data || []).map((b) => ({
      ...b,
      image: String(b.image || '').trim() || fallbackById.get(b.id) || '',
    }))
    banners.value = list.length ? list : fallbackBanners.filter((b) => b.image)
    bannerRetryStage.value = new Map()
  } catch {
    banners.value = fallbackBanners.filter((b) => b.image)
    bannerRetryStage.value = new Map()
  }
}

const pgEntryScene = computed(() => providerBannerImages.pg || '')

const displayNoticeText = computed(() =>
  pickI18nText(announcement.value.textI18n, locale.value, announcement.value.text || t('home.announcement')),
)

const hotActivityLabel = computed(() =>
  pickI18nText(announcement.value.hotActivityI18n, locale.value, announcement.value.hotActivity || t('home.hotActivity')),
)

async function loadAnnouncement() {
  try {
    const res = await api.getHomeAnnouncement(locale.value)
    announcement.value = res.data || {}
  } catch {
    announcement.value = {
      enabled: true,
      link: '/events',
      text: t('home.announcement'),
      hotActivity: t('home.hotActivity'),
      textI18n: {},
      hotActivityI18n: {},
    }
  }
}

async function refreshBalance() {
  if (!auth.isLoggedIn || wallet.balanceRefreshing) return
  await wallet.fetchBalance(true, { recoverPg: true })
}

function goPgLobby() {
  requireAuth(auth.isLoggedIn, () => {
    router.push({ path: '/lobby', query: { provider: PG_ONLY_PROVIDER_ID } })
  })
}

function onBannerError(banner, event) {
  const raw = String(banner.image || '').trim()
  const img = event?.target
  if (!img || !raw) return

  const stage = bannerRetryStage.value.get(banner.id) ?? 0
  if (stage === 0) {
    const fb = fallbackBanners.find((b) => b.id === banner.id)
    if (fb?.image) {
      bannerRetryStage.value = new Map(bannerRetryStage.value).set(banner.id, 1)
      img.src = bannerImageUrl(fb.image)
    }
  }
}

watch(
  () => route.name,
  (name) => {
    if (name === 'Home' && auth.isLoggedIn) {
      refreshBalance()
    }
  },
)

onMounted(async () => {
  const tasks = [
    loadBanners(),
    loadAnnouncement(),
  ]
  if (auth.isLoggedIn) tasks.push(wallet.fetchBalance())
  await Promise.all(tasks)
})

watch(displayBanners, (list) => {
  bannerIndex.value = 0
  if (bannerTimer) {
    clearInterval(bannerTimer)
    bannerTimer = null
  }
  if (list.length > 1) {
    bannerTimer = setInterval(() => {
      const n = displayBanners.value.length
      if (n > 1) bannerIndex.value = (bannerIndex.value + 1) % n
    }, 5000)
  }
})

watch(locale, () => {
  bannerIndex.value = 0
})

onUnmounted(() => {
  if (bannerTimer) clearInterval(bannerTimer)
})
</script>

<template>
  <div class="super-home">
    <AppDownloadBanner />

    <header class="super-home__header">
      <div class="super-home__header-left">
        <button type="button" class="super-home__menu-btn" @click="showDrawer = true" :aria-label="t('nav.profile')">
          <span class="super-home__menu-bars" aria-hidden="true">
            <i /><i /><i />
          </span>
        </button>

        <div class="super-home__logo-wrap">
          <BrandLogo variant="wordmark" :height="28" />
        </div>
      </div>

      <div class="super-home__header-actions">
        <button type="button" class="super-home__service-btn" @click="router.push('/notices')">
          <i class="iconfont icon-service" />
          <span>{{ t('home.service') }}</span>
        </button>
      </div>
    </header>

    <SideDrawer :open="showDrawer" @close="showDrawer = false" />

    <div v-if="displayBanners.length" class="super-home__banner-wrap">
      <div
        v-for="(banner, i) in displayBanners"
        :key="banner.id"
        class="super-home__banner"
        :class="{ 'super-home__banner--active': i === bannerIndex }"
      >
        <img
          :src="bannerImageUrl(banner.image)"
          :alt="banner.title || `banner-${banner.id}`"
          class="super-home__banner-img"
          fetchpriority="high"
          decoding="async"
          @error="onBannerError(banner, $event)"
        />
      </div>
      <div v-if="displayBanners.length > 1" class="super-home__banner-dots">
        <span
          v-for="(_, i) in displayBanners"
          :key="i"
          class="super-home__banner-dot"
          :class="{ 'super-home__banner-dot--active': i === bannerIndex }"
        />
      </div>
    </div>

    <div v-if="announcement.enabled && displayNoticeText" class="super-home__notice">
      <span class="super-home__notice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M4 10.5v3c0 .8.7 1.5 1.5 1.5H7l4.2 3.4c.5.4 1.3.1 1.3-.6V6.2c0-.7-.8-1-1.3-.6L7 9H5.5C4.7 9 4 9.7 4 10.5z" fill="url(#noticeHorn)" />
          <path d="M16.2 8.2a4.6 4.6 0 010 7.6M18.5 6a7.4 7.4 0 010 12" stroke="var(--accent)" stroke-width="1.7" stroke-linecap="round" />
          <defs>
            <linearGradient id="noticeHorn" x1="4" y1="6" x2="14" y2="18" gradientUnits="userSpaceOnUse">
              <stop stop-color="#cbb8ff" />
              <stop offset="1" stop-color="var(--accent)" />
            </linearGradient>
          </defs>
        </svg>
      </span>
      <div class="super-home__notice-track">
        <span class="super-home__notice-text">{{ displayNoticeText }}</span>
      </div>
      <button type="button" class="super-home__notice-link" @click="router.push(announcement.link || '/events')">
        <svg class="super-home__notice-flame" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5c1.2 2.2-.2 3.4-.2 4.8 0 1 .7 1.7 1.6 1.7 1.4 0 2.6-1.4 2.6-3.3 1.6 1.6 2.5 3.1 2.5 5 0 3-2.4 5.3-5.5 5.3S3.5 12.7 3.5 9.7c0-2.4 1.6-4.2 2.6-5.4.5 1.3 1.2 2 1.9 2.2Z" fill="currentColor" />
        </svg>
        {{ hotActivityLabel }}
      </button>
    </div>

    <HomeUserPanel />

    <div v-if="!auth.isLoggedIn" class="super-home__auth-row">
      <button type="button" class="super-home__auth-btn super-home__auth-btn--login" @click="openLogin('login')">
        {{ t('auth.login') }}
      </button>
      <button type="button" class="super-home__auth-btn super-home__auth-btn--register" @click="openLogin('register')">
        <span class="super-home__auth-ribbon">{{ t('home.firstDepositTag') }}</span>
        {{ t('auth.register') }}
      </button>
    </div>

    <section class="super-home__section super-home__section--pg-entry">
      <PgProviderEntryCard :scene-src="pgEntryScene" @enter="goPgLobby" />
    </section>

    <footer class="super-home__footer">
      <p class="super-home__footer-copy">© 2024 PG BAXI. {{ t('home.copyright') }}</p>
    </footer>
  </div>
</template>

<style scoped lang="scss">
.super-home {
  background: var(--bg-secondary);
  color: var(--text-primary);
  min-height: 100%;
  padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px));
  position: relative;
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  box-sizing: border-box;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: var(--bg-card);
    position: sticky;
    top: 0;
    z-index: 50;
    box-shadow: 0 1px 0 var(--border);
  }

  &__header-left {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    flex: 1;
  }

  &__menu-btn {
    padding: 4px;
    display: flex;
    flex-shrink: 0;
  }

  &__menu-bars {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
    width: 20px;
    height: 20px;

    i {
      display: block;
      height: 2px;
      border-radius: 1px;
      background: var(--text-primary);
    }
  }

  &__logo-wrap {
    display: flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
  }

  &__header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    margin-left: auto;
  }

  &__balance {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--accent-gold);
    font-weight: 700;
    cursor: pointer;
    max-width: 96px;
    min-width: 0;

    &--refreshing {
      cursor: wait;
      opacity: 0.92;
    }

    &:disabled {
      cursor: wait;
    }
  }

  &__balance-refresh,
  .icon-refresh.is-spinning {
    flex-shrink: 0;
    font-size: 12px !important;
    line-height: 1;
    color: var(--accent-gold);
  }

  &__balance-amount {
    font-size: 13px;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    color: var(--accent-gold);
  }

  &__service-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    color: var(--accent-gold);
    font-size: 11px;
    font-weight: 700;
    background: color-mix(in srgb, var(--accent-gold) 12%, var(--bg-card));
    border: 1px solid color-mix(in srgb, var(--accent-gold) 28%, var(--border));
    border-radius: 999px;
    cursor: pointer;
    white-space: nowrap;
    box-shadow: 0 1px 3px color-mix(in srgb, var(--accent-gold) 18%, transparent);

    .iconfont {
      font-size: 15px;
      color: var(--accent-gold);
    }
  }

  &__user-panel {
    margin: 0 8px 4px;
    padding: 10px 10px 8px;
    background: var(--bg-card);
    border-radius: 10px;
    box-shadow: var(--shadow);
  }

  &__user-top {
    margin-bottom: 10px;
  }

  &__user-info {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  &__user-avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--bg-elevated);
    color: var(--text-muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__user-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
  }

  &__vip-badge {
    flex-shrink: 0;
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--brand-gradient);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.2;
  }

  &__quick-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
  }

  &__quick-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text-secondary);
    font-size: 11px;
    cursor: pointer;
  }

  &__quick-icon {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-elevated);
    color: var(--accent-gold);
    border: 1px solid rgba(123, 97, 199, 0.25);
  }

  &__login-btn {
    background: linear-gradient(to right, #3981ef, #65dbfb);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    padding: 6px 14px;
    border-radius: 20px;
  }

  &__icon-btn {
    padding: 4px;

    &--round {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--bg-elevated);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: var(--shadow);
      border: 1px solid var(--border);

      .iconfont {
        font-size: 20px;
        color: #2979ff;
      }
    }
  }

  &__toolbar {
    display: none;
  }

  &__auth-row {
    display: flex;
    gap: 6px;
    padding: 0 8px 4px;
  }

  &__auth-btn {
    flex: 1;
    height: 36px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    letter-spacing: 0.02em;

    &--login {
      background: var(--bg-card);
      border: 1.5px solid var(--accent-gold-light);
      color: var(--accent-gold-hover);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent-gold) 14%, transparent);
    }

    &--register {
      position: relative;
      background: var(--brand-gradient);
      border: none;
      color: #fff;
      overflow: visible;
      box-shadow: 0 4px 12px color-mix(in srgb, var(--accent-gold) 35%, transparent);
    }
  }

  &__auth-ribbon {
    position: absolute;
    top: -8px;
    right: 8px;
    font-size: 9px;
    font-weight: 700;
    padding: 3px 7px;
    border-radius: 6px;
    background: linear-gradient(135deg, #ff6b6b, #e74c3c);
    color: #fff;
    transform: rotate(8deg);
    line-height: 1.2;
    white-space: nowrap;
    box-shadow: 0 2px 6px rgba(231, 76, 60, 0.4);
  }

  &__tabs-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 6px 8px 12px;
    min-width: 0;
  }

  &__tabs {
    display: flex;
    gap: 10px;
    flex-shrink: 0;
    padding: 4px 0;
    background: transparent;
    border: none;
    box-shadow: none;
  }

  &__pill {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-muted);
    background: var(--bg-card);
    border: 1px solid var(--border);
    cursor: pointer;
    transition: background 0.2s, color 0.2s, border-color 0.2s, box-shadow 0.2s;

    &--active {
      color: #fff;
      border-color: transparent;
      background: var(--brand-gradient);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent-gold) 28%, transparent);

      .super-home__pill-icon {
        filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.28));
      }
    }
  }

  &__pill-icon {
    width: 24px;
    height: 24px;
    flex-shrink: 0;
    object-fit: contain;
    object-position: center;
    display: block;
    filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.12));
  }

  &__pill--active &__pill-icon {
    /* knock cream AI background into gold pill */
    mix-blend-mode: multiply;
  }

  &__section {
    margin: 0 8px 12px;
    background: var(--bg-card);
    border-radius: 12px;
    padding: 12px 0 10px;
    box-shadow: var(--shadow);

    &--pg-entry {
      margin: 2px 8px 8px;
      padding: 0;
      background: transparent;
      box-shadow: none;
      border: none;
    }

    &--hot {
      margin-top: 0;
      border: 1px solid rgba(123, 97, 199, 0.18);
      background:
        radial-gradient(120% 60% at 100% 0%, rgba(245, 208, 96, 0.16) 0%, transparent 55%),
        linear-gradient(180deg, color-mix(in srgb, var(--bg-card) 78%, #f3effc) 0%, var(--bg-card) 48%);
      padding-bottom: 14px;
    }
  }

  &__section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 10px 8px;
    min-width: 0;
  }

  &__section-title-group {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    flex-wrap: wrap;
  }

  &__section-sub {
    font-size: 12px;
    color: var(--text-muted);
    font-weight: 500;
  }

  &__section-link {
    flex-shrink: 0;
    padding: 0;
    border: none;
    background: none;
    font-size: 12px;
    color: var(--accent-gold);
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }

  &__section-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
    flex-shrink: 0;

    &--solo {
      padding: 0 10px 8px;
    }
  }

  &__section-dot {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    transform: rotate(45deg);
    background: var(--brand-gradient);
    flex-shrink: 0;
  }

  &__featured {
    position: relative;
    display: block;
    min-height: 118px;
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    text-align: left;
    cursor: pointer;
    background: var(--bg-card);
    box-shadow: var(--shadow);

    &--scroll {
      flex-shrink: 0;
      width: 78vw;
      max-width: 300px;
    }

    &--hero {
      width: 84vw;
      max-width: 320px;
      min-height: 124px;
      border-color: rgba(212, 168, 75, 0.35);
      box-shadow: 0 4px 14px rgba(123, 97, 199, 0.12);
    }
  }

  &__classic-scroll {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 0 10px 8px;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
    touch-action: pan-x;
    -webkit-overflow-scrolling: touch;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__classic-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    padding: 0 10px;
  }

  &__mini-card {
    position: relative;
    min-height: 92px;
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
    text-align: left;
    cursor: pointer;
    background: var(--bg-card);
    box-shadow: var(--shadow);
  }

  &__mini-body {
    position: relative;
    z-index: 1;
    padding: 10px 8px;
    max-width: 58%;
  }

  &__mini-name {
    margin: 0;
    font-size: 15px;
    font-weight: 800;
    color: var(--provider-color, #333);
    line-height: 1.15;
  }

  &__mini-sub {
    margin: 4px 0 0;
    font-size: 10px;
    color: var(--text-muted);
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__mini-art {
    position: absolute;
    right: -2px;
    bottom: 0;
    width: 72px;
    height: 72px;
    object-fit: contain;
    pointer-events: none;
  }

  &__drag-scroll {
    cursor: grab;
    user-select: none;

    &.is-drag-scroll {
      cursor: grabbing;
    }
  }

  &__featured-body {
    position: relative;
    z-index: 1;
    padding: 12px 10px 10px;
    max-width: 58%;
  }

  &__featured-name {
    margin: 0;
    font-size: 22px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1.1;

    .super-home__featured--hero & {
      font-size: 24px;
      color: var(--provider-color, var(--text-primary));
    }
  }

  &__featured-sub {
    margin: 5px 0 0;
    font-size: 11px;
    color: var(--text-muted);
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__featured-icons {
    display: flex;
    gap: 4px;
    margin-top: 6px;

    span {
      width: 14px;
      height: 14px;
      border-radius: 3px;
      background: var(--bg-elevated);
      opacity: 0.85;
    }
  }

  &__featured-art {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 130px;
    height: 118px;
    object-fit: contain;
    object-position: right bottom;
    pointer-events: none;

    .super-home__featured--hero & {
      width: 148px;
      height: 124px;
    }
  }

  &__rebate {
    display: inline-block;
    margin-top: 10px;
    padding: 4px 10px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 700;
    color: #8a5a00;
    background: linear-gradient(135deg, #d4c4f5, #b5a0f0);
    border: 1px solid rgba(200, 149, 44, 0.25);

    &--sm {
      margin-top: 8px;
      font-size: 9px;
      padding: 3px 8px;
      border-radius: 10px;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__banner-wrap {
    position: relative;
    margin: 8px 8px 10px;
    border-radius: 8px;
    overflow: hidden;
    box-sizing: border-box;
    aspect-ratio: 375 / 140;
    background: #0d1117;
    box-shadow: var(--shadow);
  }

  &__banner-dots {
    position: absolute;
    bottom: 8px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
    gap: 5px;
    z-index: 2;
  }

  &__banner-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.45);

    &--active {
      width: 14px;
      border-radius: 3px;
      background: #fff;
    }
  }

  &__notice {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 6px 8px 6px;
    padding: 7px 8px 7px 10px;
    background:
      linear-gradient(180deg, color-mix(in srgb, var(--bg-card) 88%, var(--accent-soft-bg)) 0%, var(--bg-card) 100%);
    border: 1px solid rgba(123, 97, 199, 0.16);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
  }

  &__notice-icon {
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: linear-gradient(160deg, var(--accent-soft-bg-3), color-mix(in srgb, var(--accent-gold) 35%, #d4c4f5));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7);

    svg {
      width: 15px;
      height: 15px;
      display: block;
    }
  }

  &__notice-track {
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }

  &__notice-text {
    display: inline-block;
    white-space: nowrap;
    font-size: 12px;
    color: var(--text-secondary);
    animation: notice-marquee 20s linear infinite;
  }

  &__notice-link {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    padding: 5px 11px;
    border-radius: 999px;
    border: none;
    background: var(--brand-gradient);
    color: #fff;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 0 2px 8px color-mix(in srgb, var(--accent-gold) 28%, transparent);
  }

  &__notice-flame {
    width: 11px;
    height: 11px;
    flex-shrink: 0;
    display: block;
  }

  &__banner {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 0.5s;

    &--active { opacity: 1; }
  }

  &__banner-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center center;
    display: block;
  }

  &__loading {
    text-align: center;
    color: var(--text-muted);
    padding: 24px;
    font-size: 13px;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 0 max(8px, env(safe-area-inset-right, 0px)) 0 max(8px, env(safe-area-inset-left, 0px));

    &--hot {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px 7px;
      padding-bottom: 6px;
    }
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
    transition: transform 0.18s ease;

    &:active {
      transform: scale(0.97);
    }
  }

  &__game-cover {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 12px;
    position: relative;
    overflow: hidden;
    background: var(--bg-elevated);
    border: 1px solid rgba(0, 0, 0, 0.05);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.55) inset,
      0 3px 10px rgba(0, 0, 0, 0.08);

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.22) 0%, transparent 42%);
      pointer-events: none;
      z-index: 2;
    }

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 48%;
      background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.48) 100%);
      pointer-events: none;
      z-index: 2;
    }

    &--fallback {
      border-color: rgba(123, 97, 199, 0.22);
      box-shadow:
        0 1px 0 rgba(255, 255, 255, 0.35) inset,
        0 3px 10px rgba(123, 97, 199, 0.12);

      &::after {
        opacity: 0.28;
      }
    }
  }

  &__game-skeleton {
    position: absolute;
    inset: 0;
    z-index: 1;
    background:
      linear-gradient(120deg, transparent 25%, rgba(255, 255, 255, 0.45) 50%, transparent 75%),
      linear-gradient(160deg, var(--accent-soft-bg) 0%, var(--bg-elevated) 55%, var(--accent-soft-bg-2) 100%);
    background-size: 200% 100%, 100% 100%;
    animation: game-shimmer 1.15s ease-in-out infinite;
  }

  &__game-fallback {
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

  &__game-fallback-art {
    width: 38%;
    height: 38%;
    object-fit: contain;
    display: block;
    opacity: 0.78;
  }

  &__game-img {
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

  &__game-hot {
    position: absolute;
    top: 5px;
    left: 5px;
    z-index: 3;
    background: linear-gradient(135deg, #ff6b6b, #e74c3c);
    color: #fff;
    font-size: 8px;
    font-weight: 700;
    padding: 2px 5px;
    border-radius: 4px;
    box-shadow: 0 1px 3px rgba(231, 76, 60, 0.35);
  }

  &__game-mult {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 3;
    padding: 3px 7px 5px;
    background: linear-gradient(135deg, #ff5a5a, #c0392b);
    color: #fff;
    font-size: 8px;
    font-weight: 700;
    border-radius: 10px 0 8px 0;
    line-height: 1.2;
    max-width: 72%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    box-shadow: 0 1px 4px rgba(192, 57, 43, 0.3);
  }

  &__game-fav {
    position: absolute;
    top: 5px;
    right: 5px;
    z-index: 4;
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    border-radius: 50%;
    color: #d0d0d0;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
    cursor: pointer;

    svg {
      display: block;
      flex-shrink: 0;
    }

    &--on {
      color: #e74c3c;
      background: #fff;
    }
  }

  &__game-provider {
    position: absolute;
    left: 5px;
    bottom: 5px;
    z-index: 3;
    background: rgba(20, 20, 20, 0.55);
    backdrop-filter: blur(4px);
    color: #fff;
    font-size: 7px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 999px;
    max-width: calc(100% - 10px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__game-name {
    font-size: 11px;
    color: var(--text-primary);
    margin-top: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
    text-align: center;
    line-height: 1.25;
    font-weight: 600;
    letter-spacing: 0.01em;
  }

  &__lobby-entry {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    width: calc(100% - 20px);
    margin: 12px 10px 0;
    padding: 11px 12px;
    border: none;
    border-radius: 12px;
    background: var(--accent-gradient-vertical);
    box-shadow: 0 3px 10px rgba(123, 97, 199, 0.28);
    cursor: pointer;
    transition: transform 0.15s ease, filter 0.15s ease;

    &:active {
      transform: scale(0.98);
      filter: brightness(0.96);
    }
  }

  &__lobby-entry-title {
    font-size: 15px;
    font-weight: 800;
    color: #fff;
    letter-spacing: 0.03em;
    text-shadow: 0 1px 1px rgba(0, 0, 0, 0.15);
  }

  &__lobby-entry-hint {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.88);
  }

  &__footer {
    margin-top: 2px;
    padding: 4px 8px;
    text-align: center;
    background: transparent;
  }

  &__footer-copy {
    font-size: 11px;
    color: var(--text-muted);
    margin: 0;
  }
}

@keyframes game-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@keyframes notice-marquee {
  0% { transform: translateX(0); }
  100% { transform: translateX(-100%); }
}
</style>
