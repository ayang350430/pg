<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import { openLogin } from '@/composables/useAuthModal'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import api from '@/api'

const router = useRouter()
const { t } = useI18n()
const auth = useAuthStore()
const { formatUsdt } = useDisplayCurrency()
const levels = ref([])
const selectedLevel = ref(0)
const vipInfo = ref(null)

const TIER_THEME = {
  0: { key: 'bronze' },
  1: { key: 'silver' },
  2: { key: 'gold' },
  3: { key: 'platinum' },
}

const vipPerks = [
  { key: 'dailyBonus', iconClass: 'icon-aixin' },
  { key: 'promotionBonus', iconClass: 'icon-dianzan' },
  { key: 'exclusiveGift', iconClass: 'icon-version' },
  { key: 'birthdayBonus', iconClass: 'icon-friendfill' },
]

const userVipLevel = computed(() => auth.user?.vipLevel ?? 0)

const selectedLevelData = computed(() => levels.value.find((v) => v.level === selectedLevel.value))

const tierTheme = computed(() => TIER_THEME[selectedLevel.value] || TIER_THEME[0])

const isUserLevel = computed(() => auth.isLoggedIn && selectedLevel.value === userVipLevel.value)

const isLocked = computed(() => auth.isLoggedIn && selectedLevel.value > userVipLevel.value)

const isMaxLevel = computed(() => auth.isLoggedIn && !vipInfo.value?.next)

const vipProgress = computed(() => {
  const recharge = auth.user?.rechargeProgress ?? 0
  const bet = auth.user?.betProgress ?? 0
  return Math.min(100, Math.round((recharge + bet) / 2))
})

const pointsNeeded = computed(() => {
  const next = vipInfo.value?.next
  if (!next || !auth.user) return 0
  const rechargeGap = Math.max(0, Number(next.totalRecharge || 0) - Number(auth.user.totalRecharge || 0))
  const betGap = Math.max(0, Number(next.totalBet || 0) - Number(auth.user.totalBet || 0))
  return Math.ceil(Math.max(rechargeGap, betGap))
})

const benefitRows = computed(() => {
  const lv = selectedLevelData.value
  if (!lv) return []
  return [
    { key: 'upgradeBonus', value: lv.upgradeBonus, highlight: true },
    { key: 'singleWithdraw', value: lv.singleWithdraw },
    { key: 'dayWithdraw', value: lv.dayWithdraw },
    { key: 'dayWithdrawCount', value: lv.dayWithdrawCount, unit: t('vip.times') },
    { key: 'withdrawFee', value: lv.withdrawFee, unit: '%' },
    { key: 'totalRecharge', value: lv.totalRecharge, requirement: true },
    { key: 'totalBet', value: lv.totalBet, requirement: true },
  ]
})

function fmtMoney(value) {
  return formatUsdt(value)
}

function fmtValue(row) {
  if (row.unit === '%') return `${Number(row.value || 0).toFixed(1)}%`
  if (row.unit) return `${row.value || 0} ${row.unit}`
  if (row.requirement || row.key === 'upgradeBonus' || row.key.includes('Withdraw')) {
    return fmtMoney(row.value)
  }
  return String(row.value ?? 0)
}

onMounted(async () => {
  const res = await api.getVipList()
  levels.value = res.data || []
  if (auth.isLoggedIn) {
    const info = await api.getVipInfo()
    vipInfo.value = info.data
    selectedLevel.value = auth.user?.vipLevel || 0
  } else {
    selectedLevel.value = 0
  }
})

function selectLevel(lv) {
  selectedLevel.value = lv
}

function goDeposit() {
  if (!auth.isLoggedIn) {
    openLogin('login')
    return
  }
  router.push('/deposit')
}

function goPlay() {
  router.push('/')
}
</script>

<template>
  <div class="vip-hub">
    <header class="vip-hub__hero">
      <div class="vip-hub__hero-bg" aria-hidden="true" />
      <span class="vip-hub__crown" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M4.5 15.5l1.8-8 3.7 3.5L12 5.5l2 5.5 3.7-3.5 1.8 8H4.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M5.5 18.5h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </span>
      <h1 class="vip-hub__hero-title">{{ t('vip.title') }}</h1>
      <p class="vip-hub__hero-sub">{{ t('vip.subtitle') }}</p>
    </header>

    <div v-if="!auth.isLoggedIn" class="vip-hub__guest">
      <div class="vip-hub__guest-card">
        <span class="vip-hub__guest-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M4.5 15.5l1.8-8 3.7 3.5L12 5.5l2 5.5 3.7-3.5 1.8 8H4.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M5.5 18.5h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
        <h2>{{ t('vip.title') }}</h2>
        <p>{{ t('vip.loginHint') }}</p>
        <button class="vip-hub__btn vip-hub__btn--gold" type="button" @click="openLogin('login')">
          {{ t('auth.login') }}
        </button>
        <button class="vip-hub__btn vip-hub__btn--ghost" type="button" @click="openLogin('register')">
          {{ t('auth.register') }}
        </button>
      </div>
    </div>

    <section v-else class="vip-hub__status">
      <div class="vip-hub__status-top">
        <div>
          <p class="vip-hub__status-label">{{ t('vip.currentLevel') }}</p>
          <p class="vip-hub__status-name">
            {{ auth.user?.vipName || selectedLevelData?.name }}
          </p>
        </div>
        <span class="vip-hub__status-badge">VIP{{ userVipLevel }}</span>
      </div>
      <div class="vip-hub__status-track">
        <span class="vip-hub__status-tag">VIP{{ userVipLevel }}</span>
        <div class="vip-hub__status-bar">
          <div class="vip-hub__status-fill" :style="{ width: `${vipProgress}%` }" />
        </div>
        <span class="vip-hub__status-tag vip-hub__status-tag--next">
          {{ isMaxLevel ? 'MAX' : `VIP${userVipLevel + 1}` }}
        </span>
      </div>
      <p v-if="!isMaxLevel" class="vip-hub__status-hint">
        {{ t('profile.pointsToUpgrade', { points: pointsNeeded }) }}
      </p>
      <p v-else class="vip-hub__status-hint">{{ t('vip.maxLevel') }}</p>
    </section>

    <div class="vip-hub__tabs">
      <button
        v-for="lv in levels"
        :key="lv.level"
        type="button"
        class="vip-hub__tab"
        :class="[
          `vip-hub__tab--${TIER_THEME[lv.level]?.key || 'bronze'}`,
          {
            'vip-hub__tab--active': selectedLevel === lv.level,
            'vip-hub__tab--locked': auth.isLoggedIn && lv.level > userVipLevel,
          },
        ]"
        @click="selectLevel(lv.level)"
      >
        <span>{{ lv.name }}</span>
      </button>
    </div>

    <section
      v-if="selectedLevelData"
      class="vip-hub__detail"
      :class="`vip-hub__detail--${tierTheme.key}`"
    >
      <div class="vip-hub__detail-head">
        <div>
          <p class="vip-hub__detail-kicker">{{ t('vip.viewingLevel') }}</p>
          <h2>{{ selectedLevelData.name }}</h2>
        </div>
        <span
          v-if="auth.isLoggedIn"
          class="vip-hub__detail-state"
          :class="{
            'vip-hub__detail-state--current': isUserLevel,
            'vip-hub__detail-state--locked': isLocked,
          }"
        >
          {{ isUserLevel ? t('vip.current') : isLocked ? t('vip.locked') : t('vip.unlocked') }}
        </span>
      </div>

      <div class="vip-hub__perks">
        <div v-for="item in vipPerks" :key="item.key" class="vip-hub__perk">
          <span class="vip-hub__perk-icon" aria-hidden="true">
            <i class="iconfont" :class="item.iconClass" />
          </span>
          <span>{{ t(`profile.${item.key}`) }}</span>
        </div>
      </div>

      <h3 class="vip-hub__section-title">{{ t('vip.benefits') }}</h3>
      <div class="vip-hub__rows">
        <div
          v-for="row in benefitRows"
          :key="row.key"
          class="vip-hub__row"
        >
          <span>{{ t(`vip.${row.key}`) }}</span>
          <span :class="{ 'vip-hub__row-value--gold': row.highlight }">{{ fmtValue(row) }}</span>
        </div>
      </div>

      <div v-if="auth.isLoggedIn && isUserLevel && !isMaxLevel" class="vip-hub__progress">
        <h3 class="vip-hub__section-title">{{ t('vip.yourProgress') }}</h3>
        <div class="vip-hub__progress-item">
          <div class="vip-hub__progress-meta">
            <span>{{ t('vip.rechargeProgress') }}</span>
            <span>{{ auth.user.rechargeProgress }}%</span>
          </div>
          <div class="vip-hub__progress-bar">
            <div :style="{ width: `${auth.user.rechargeProgress}%` }" />
          </div>
          <p class="vip-hub__progress-sub">
            {{ fmtMoney(auth.user.totalRecharge) }} / {{ fmtMoney(vipInfo?.next?.totalRecharge) }}
          </p>
        </div>
        <div class="vip-hub__progress-item">
          <div class="vip-hub__progress-meta">
            <span>{{ t('vip.betProgress') }}</span>
            <span>{{ auth.user.betProgress }}%</span>
          </div>
          <div class="vip-hub__progress-bar">
            <div :style="{ width: `${auth.user.betProgress}%` }" />
          </div>
          <p class="vip-hub__progress-sub">
            {{ fmtMoney(auth.user.totalBet) }} / {{ fmtMoney(vipInfo?.next?.totalBet) }}
          </p>
        </div>
      </div>

      <div class="vip-hub__actions">
        <button class="vip-hub__btn vip-hub__btn--gold" type="button" @click="goDeposit">
          {{ t('auth.onlineSupport') }}
        </button>
        <button class="vip-hub__btn vip-hub__btn--ghost" type="button" @click="goPlay">
          {{ t('games.play') }}
        </button>
      </div>
    </section>

    <section v-if="levels.length" class="vip-hub__compare">
      <h3 class="vip-hub__section-title">{{ t('vip.allLevels') }}</h3>
      <div class="vip-hub__compare-scroll">
        <table class="vip-hub__table">
          <thead>
            <tr>
              <th>{{ t('vip.level') }}</th>
              <th>{{ t('vip.upgradeBonus') }}</th>
              <th>{{ t('vip.singleWithdraw') }}</th>
              <th>{{ t('vip.totalRecharge') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="lv in levels"
              :key="lv.level"
              :class="{ 'vip-hub__table-row--active': selectedLevel === lv.level }"
              @click="selectLevel(lv.level)"
            >
              <td>{{ lv.name }}</td>
              <td>{{ fmtMoney(lv.upgradeBonus) }}</td>
              <td>{{ fmtMoney(lv.singleWithdraw) }}</td>
              <td>{{ fmtMoney(lv.totalRecharge) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.vip-hub {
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
      radial-gradient(circle at 20% 28%, var(--hero-glow-1), transparent 46%),
      radial-gradient(circle at 80% 75%, var(--hero-glow-2), transparent 40%);
    pointer-events: none;
  }

  &__crown {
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

  &__guest {
    display: flex;
    justify-content: center;
    margin-bottom: 14px;
  }

  &__guest-card {
    width: 100%;
    max-width: 360px;
    background: var(--bg-card, #fff);
    border-radius: 16px;
    padding: 28px 22px;
    text-align: center;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);

    h2 { font-size: 18px; margin-bottom: 8px; }
    p { color: var(--text-muted, #888); font-size: 14px; margin-bottom: 18px; }
  }

  &__guest-icon {
    display: inline-flex;
    width: 56px;
    height: 56px;
    align-items: center;
    justify-content: center;
    border-radius: 14px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.28);
    color: var(--accent-gold);
    margin-bottom: 14px;

    svg { width: 28px; height: 28px; display: block; }
  }

  &__status {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 14px;
    margin-bottom: 12px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__status-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
  }

  &__status-label {
    font-size: 11px;
    color: var(--text-muted, #999);
    margin-bottom: 4px;
  }

  &__status-name {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary, #1a1a1a);
  }

  &__status-badge {
    flex-shrink: 0;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    color: #8b6914;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.35);
  }

  &__status-track {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  &__status-tag {
    font-size: 10px;
    font-weight: 700;
    color: var(--accent-gold);
    flex-shrink: 0;

    &--next { color: var(--text-muted, #aaa); }
  }

  &__status-bar {
    flex: 1;
    height: 6px;
    background: var(--bg-elevated, #ececec);
    border-radius: 999px;
    overflow: hidden;
  }

  &__status-fill {
    height: 100%;
    background: var(--brand-gradient);
    border-radius: 999px;
    transition: width 0.3s ease;
  }

  &__status-hint {
    font-size: 12px;
    color: var(--text-muted, #888);
  }

  &__tabs {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    margin-bottom: 12px;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
  }

  &__tab {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 14px;
    border-radius: 999px;
    border: 1px solid var(--border, #e5e5e5);
    background: var(--bg-card, #fff);
    font-size: 13px;
    color: var(--text-muted, #888);

    &--active {
      font-weight: 600;
      color: #fff;
      border-color: transparent;
      background: var(--accent-gradient-vertical);
      box-shadow: 0 2px 8px rgba(123, 97, 199, 0.28);
    }

    &--locked:not(.vip-hub__tab--active) {
      opacity: 0.55;
    }
  }

  &__detail {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 14px;
    margin-bottom: 12px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
    border-top: 3px solid var(--accent-gold);

    &--bronze { border-top-color: #b87333; }
    &--silver { border-top-color: #9ca3af; }
    &--gold { border-top-color: var(--accent); }
    &--platinum { border-top-color: #8b7bb5; }
  }

  &__detail-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }

  &__detail-kicker {
    font-size: 11px;
    color: var(--text-muted, #999);
    margin-bottom: 4px;
  }

  &__detail-head h2 {
    font-size: 20px;
    font-weight: 700;
    color: var(--text-primary, #222);
  }

  &__detail-state {
    flex-shrink: 0;
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 10px;
    background: #f0fdf4;
    color: #16a34a;

    &--locked {
      background: var(--bg-elevated, #f5f5f5);
      color: var(--text-muted, #999);
    }

    &--current {
      background: var(--accent-soft-bg-3);
      color: var(--accent-muted);
    }
  }

  &__perks {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 16px;
    text-align: center;
  }

  &__perk {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    color: var(--text-secondary, #666);
    line-height: 1.3;
  }

  &__perk-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.28);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);

    .iconfont { font-size: 16px; line-height: 1; }
  }

  &__section-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-primary, #333);
    margin-bottom: 10px;
  }

  &__rows { margin-bottom: 14px; }

  &__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 11px 0;
    border-bottom: 1px solid var(--border, #f0f0f0);
    font-size: 13px;
    color: var(--text-secondary, #555);

    &:last-child { border-bottom: none; }
  }

  &__row-value--gold {
    color: var(--accent-gold);
    font-weight: 600;
  }

  &__progress {
    margin-bottom: 14px;
    padding-top: 4px;
  }

  &__progress-item {
    margin-bottom: 12px;
    &:last-child { margin-bottom: 0; }
  }

  &__progress-meta {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--text-secondary, #666);
    margin-bottom: 6px;
  }

  &__progress-bar {
    height: 6px;
    background: var(--bg-elevated, #ececec);
    border-radius: 999px;
    overflow: hidden;

    div {
      height: 100%;
      background: var(--brand-gradient);
      border-radius: 999px;
    }
  }

  &__progress-sub {
    margin-top: 4px;
    font-size: 11px;
    color: var(--text-muted, #aaa);
  }

  &__actions {
    display: flex;
    gap: 10px;
    margin-top: 4px;
  }

  &__btn {
    flex: 1;
    padding: 11px 14px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    text-align: center;

    &--gold {
      background: var(--accent-gradient-vertical);
      color: #fff;
      border: none;
    }

    &--ghost {
      background: var(--bg-card, #fff);
      color: var(--text-secondary, #666);
      border: 1px solid var(--border, #e0e0e0);
    }
  }

  &__compare {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 14px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__compare-scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  &__table {
    width: 100%;
    min-width: 420px;
    border-collapse: collapse;
    font-size: 12px;

    th,
    td {
      padding: 10px 8px;
      text-align: left;
      border-bottom: 1px solid var(--border, #f0f0f0);
      white-space: nowrap;
    }

    th {
      color: var(--text-muted, #999);
      font-weight: 500;
    }

    td { color: var(--text-secondary, #444); }

    tbody tr {
      cursor: pointer;
      &:hover { background: #fafafa; }
    }
  }

  &__table-row--active {
    background: var(--accent-soft-bg-3) !important;

    td:first-child {
      color: var(--accent-gold);
      font-weight: 600;
    }
  }
}
</style>
