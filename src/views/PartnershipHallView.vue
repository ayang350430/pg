<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import api from '@/api'
import { copyToClipboard } from '@/utils/clipboard'
import { buildRegisterInviteLink } from '@/utils/publicSiteUrl'
import { PARTNERSHIP_SEEN_KEY, partnershipFinanceRows } from '@/data/partnershipPlan'
import {
  financeForTab,
  overviewForTeam,
  statsForTab,
  visibleTiers,
} from '@/utils/partnershipTeam'
import { formatCommissionRateLabel } from '@/utils/partnershipCommission'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'

const router = useRouter()
const { t } = useI18n()
const auth = useAuthStore()
const partnershipConfig = usePartnershipConfigStore()
const { fmt, ensureRate } = usePartnershipMoney()

const tab = ref('all')
const loading = ref(true)
const team = ref(null)
const copiedShare = ref(false)

const shareInviteCode = computed(() => team.value?.root?.inviteCode || auth.user?.inviteCode || '')
const inviteLink = computed(() => buildRegisterInviteLink(shareInviteCode.value))

const tabs = [
  { id: 'all', labelKey: 'partnership.tabAll' },
  { id: 'direct', labelKey: 'partnership.tabDirect' },
  { id: 'team', labelKey: 'partnership.tabTeam' },
]

const overviewStats = computed(() => {
  const o = overviewForTeam(team.value)
  return [
    { key: 'netProfit', labelKey: 'partnership.monthNetProfit', value: fmt(o.netProfit) },
    { key: 'estCommission', labelKey: 'partnership.monthEstCommission', value: fmt(o.estCommission) },
  ]
})

const memberStats = computed(() => {
  const stats = statsForTab(team.value, tab.value)
  return [
    { key: 'subordinates', labelKey: 'partnership.subordinates', value: String(stats.count) },
    { key: 'firstDeposit', labelKey: 'partnership.firstDepositCount', value: String(stats.firstDeposit) },
    { key: 'monthRegister', labelKey: 'partnership.monthRegister', value: String(stats.monthRegister) },
    { key: 'monthActive', labelKey: 'partnership.monthActive', value: String(stats.monthActive) },
  ]
})

const financeValues = computed(() => {
  const data = financeForTab(team.value, tab.value)
  const out = {}
  partnershipFinanceRows.flat().forEach((key) => {
    out[key] = fmt(data[key] ?? 0)
  })
  return out
})

const tierSections = computed(() => visibleTiers(team.value, tab.value))

const commissionPct = computed(() => formatCommissionRateLabel(
  team.value?.earnings,
  partnershipConfig.commissionRateRange,
))

function buildShareText(code, link) {
  if (!code) return ''
  return t('partnership.copyShareText', { code, link: link || buildRegisterInviteLink(code) })
}

function exitHall() {
  router.push('/profile')
}

function goRules() {
  router.push('/partnership/rules')
}

async function copyInviteShare() {
  const code = shareInviteCode.value
  if (!code) return
  const link = inviteLink.value
  const ok = await copyToClipboard(buildShareText(code, link))
  if (!ok) return
  copiedShare.value = true
  setTimeout(() => { copiedShare.value = false }, 2000)
}

async function loadTeam() {
  loading.value = true
  try {
    await ensureRate()
    const res = await api.getReferralTeam()
    team.value = res.data
    if (res.data?.partnershipConfig) {
      partnershipConfig.applyConfig(res.data.partnershipConfig)
    }
  } catch {
    team.value = null
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  localStorage.setItem(PARTNERSHIP_SEEN_KEY, '1')
  if (auth.isLoggedIn) {
    await partnershipConfig.fetchConfig(true)
    await loadTeam()
  } else {
    loading.value = false
  }
})
</script>

<template>
  <div class="partner-hall">
    <header class="partner-hall__nav">
      <button type="button" class="partner-hall__nav-btn" @click="exitHall">
        {{ t('partnership.exit') }}
      </button>
      <h1 class="partner-hall__nav-title">{{ t('partnership.hallTitle') }}</h1>
      <button type="button" class="partner-hall__nav-btn partner-hall__nav-btn--rules" @click="goRules">
        {{ t('partnership.rulesTitle') }}
      </button>
    </header>

    <p class="partner-hall__sync-hint">{{ t('partnership.syncHint', { rate: commissionPct }) }}</p>

    <section v-if="team?.root" class="partner-hall__root card">
      <div class="partner-hall__root-row">
        <div class="partner-hall__root-main">
          <span class="partner-hall__root-avatar">{{ (team.root.username || '?').slice(0, 1).toUpperCase() }}</span>
          <div class="partner-hall__root-info">
            <strong>{{ team.root.username }}</strong>
            <p>{{ t('partnership.inviteCode') }}: {{ team.root.inviteCode || '—' }}</p>
          </div>
        </div>
        <button
          type="button"
          class="partner-hall__copy-btn"
          :disabled="!(team.root.inviteCode || inviteLink)"
          @click="copyInviteShare"
        >
          {{ copiedShare ? t('common.copied') : t('partnership.copyShare') }}
        </button>
      </div>
      <div class="partner-hall__root-stats">
        <span>{{ t('partnership.rebatesTotal') }}: {{ fmt(team.earnings?.rebatesTotal) }}</span>
        <span>{{ t('partnership.teamCount') }}: {{ team.summary?.count ?? 0 }}</span>
      </div>
    </section>

    <section class="partner-hall__section">
      <h2 class="partner-hall__section-title">
        <span class="partner-hall__section-bar" aria-hidden="true" />
        {{ t('partnership.monthOverview') }}
      </h2>
      <div class="partner-hall__overview">
        <div v-for="item in overviewStats" :key="item.key" class="partner-hall__overview-item">
          <p class="partner-hall__overview-label">
            {{ t(item.labelKey) }}
            <span class="partner-hall__info" aria-hidden="true">i</span>
          </p>
          <p class="partner-hall__overview-value">{{ item.value }}</p>
        </div>
      </div>
    </section>

    <div class="partner-hall__tabs">
      <button
        v-for="item in tabs"
        :key="item.id"
        type="button"
        class="partner-hall__tab"
        :class="{ 'partner-hall__tab--active': tab === item.id }"
        @click="tab = item.id"
      >
        {{ t(item.labelKey) }}
      </button>
    </div>

    <div class="partner-hall__member-stats">
      <div v-for="item in memberStats" :key="item.key" class="partner-hall__member-stat">
        <p class="partner-hall__member-label">
          {{ t(item.labelKey) }}
          <span v-if="item.key === 'subordinates'" class="partner-hall__info" aria-hidden="true">i</span>
        </p>
        <p class="partner-hall__member-value">{{ item.value }}</p>
      </div>
    </div>

    <section class="partner-hall__section partner-hall__section--finance">
      <h2 class="partner-hall__section-title">
        <span class="partner-hall__section-bar" aria-hidden="true" />
        {{ t('partnership.financeReport') }}
      </h2>
      <div class="partner-hall__finance">
        <div
          v-for="(row, rowIndex) in partnershipFinanceRows"
          :key="rowIndex"
          class="partner-hall__finance-row"
        >
          <div v-for="key in row" :key="key" class="partner-hall__finance-cell">
            <p class="partner-hall__finance-label">{{ t(`partnership.finance.${key}`) }}</p>
            <p class="partner-hall__finance-value">{{ financeValues[key] }}</p>
          </div>
        </div>
      </div>
    </section>

    <section v-if="!loading && !tierSections.length" class="partner-hall__empty card">
      <p>{{ t('partnership.emptyTeam') }}</p>
      <code v-if="team?.root?.inviteCode">{{ team.root.inviteCode }}</code>
    </section>

    <section
      v-for="tier in tierSections"
      :key="tier.key"
      class="partner-hall__tier card"
    >
      <header class="partner-hall__tier-head">
        <div>
          <h3>{{ t(tier.labelKey) }}</h3>
          <span class="partner-hall__tier-tag">{{ t(tier.rateKey) }}</span>
        </div>
        <div class="partner-hall__tier-kpis">
          <span>{{ team[tier.key].count }} {{ t('invite.people') }}</span>
          <span>{{ fmt(team[tier.key].totalRecharge) }}</span>
        </div>
      </header>
      <div class="partner-hall__members">
        <div
          v-for="m in team[tier.key].members || []"
          :key="m.userId || m.username"
          class="partner-hall__member"
        >
          <div class="partner-hall__member-main">
            <span class="partner-hall__member-name">{{ m.username }}</span>
            <span class="partner-hall__member-date">{{ m.createdAt }}</span>
          </div>
          <div class="partner-hall__member-meta">
            <span>{{ fmt(m.totalRecharge) }}</span>
          </div>
        </div>
      </div>
    </section>

    <p v-if="loading" class="partner-hall__loading">{{ t('common.loading') }}</p>
  </div>
</template>

<style scoped lang="scss">
.partner-hall {
  min-height: 100%;
  padding-bottom: 16px;
  background: var(--bg-secondary);

  .card {
    margin: 10px 12px 0;
    padding: 12px;
    background: var(--bg-card);
    border-radius: 12px;
    border: 1px solid var(--border);
  }

  &__nav {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    background: var(--bg-card);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 40;
  }

  &__sync-hint {
    margin: 8px 12px 0;
    padding: 8px 10px;
    font-size: 11px;
    line-height: 1.45;
    color: var(--text-muted);
    background: var(--accent-soft-bg);
    border: 1px solid color-mix(in srgb, var(--accent) 20%, var(--border));
    border-radius: 8px;
  }

  &__root-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }

  &__root-main {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
  }

  &__root-info {
    min-width: 0;

    strong {
      display: block;
      font-size: 15px;
      color: var(--text-primary);
    }

    p {
      font-size: 11px;
      color: var(--text-muted);
      margin-top: 2px;
    }
  }

  &__copy-btn {
    flex-shrink: 0;
    padding: 7px 12px;
    border: none;
    border-radius: 999px;
    background: var(--accent-gradient-vertical);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  &__root-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 16%, var(--bg-elevated));
    color: var(--accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
  }

  &__root-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 11px;
    color: var(--text-secondary);
  }

  &__nav-title {
    font-size: 17px;
    font-weight: 700;
    color: var(--text-primary);
    text-align: center;
  }

  &__nav-btn {
    font-size: 14px;
    color: var(--text-secondary);
    padding: 4px 0;
    background: none;
    border: none;
    cursor: pointer;
    justify-self: start;

    &--rules {
      justify-self: end;
      color: var(--accent);
      font-weight: 600;
    }
  }

  &__section {
    padding: 14px 12px 0;

    &--finance {
      padding-bottom: 12px;
    }
  }

  &__section-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 10px;
  }

  &__section-bar {
    width: 3px;
    height: 14px;
    border-radius: 2px;
    background: var(--accent);
    flex-shrink: 0;
  }

  &__overview {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    background: var(--bg-card);
    border-radius: 12px;
    border: 1px solid var(--border);
    overflow: hidden;
  }

  &__overview-item {
    padding: 14px 12px;
    text-align: center;

    &:first-child {
      border-right: 1px solid var(--border);
    }
  }

  &__overview-label,
  &__member-label,
  &__finance-label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 12px;
    color: var(--text-muted);
    margin-bottom: 8px;
  }

  &__overview-value {
    font-size: 22px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1;
  }

  &__info {
    display: inline-flex;
    width: 14px;
    height: 14px;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--border));
    color: var(--accent);
    font-size: 9px;
    font-weight: 700;
    font-style: normal;
    line-height: 1;
  }

  &__tabs {
    display: flex;
    margin: 14px 12px 0;
    background: var(--bg-card);
    border-radius: 10px;
    border: 1px solid var(--border);
    overflow: hidden;
  }

  &__tab {
    flex: 1;
    padding: 11px 8px;
    font-size: 13px;
    color: var(--text-muted);
    background: transparent;
    border: none;
    cursor: pointer;
    position: relative;

    &--active {
      color: var(--accent);
      font-weight: 700;

      &::after {
        content: '';
        position: absolute;
        left: 18%;
        right: 18%;
        bottom: 0;
        height: 2px;
        border-radius: 2px 2px 0 0;
        background: var(--accent);
      }
    }
  }

  &__member-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    padding: 12px;
    background: var(--bg-card);
    margin: 10px 12px 0;
    border-radius: 12px;
    border: 1px solid var(--border);
  }

  &__member-stat {
    text-align: center;
    min-width: 0;
  }

  &__member-label {
    font-size: 10px;
    line-height: 1.3;
    margin-bottom: 6px;
  }

  &__member-value {
    font-size: 18px;
    font-weight: 800;
    color: var(--text-primary);
  }

  &__finance {
    background: var(--bg-card);
    border-radius: 12px;
    border: 1px solid var(--border);
    overflow: hidden;
  }

  &__finance-row {
    display: grid;
    grid-template-columns: 1fr 1fr;

    &:not(:last-child) {
      border-bottom: 1px solid var(--border);
    }
  }

  &__finance-cell {
    padding: 12px 10px;
    text-align: center;

    &:first-child {
      border-right: 1px solid var(--border);
    }
  }

  &__finance-label {
    font-size: 11px;
    margin-bottom: 6px;
    line-height: 1.35;
  }

  &__finance-value {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
  }

  &__empty {
    text-align: center;
    font-size: 13px;
    color: var(--text-muted);

    code {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 10px;
      border-radius: 6px;
      background: var(--bg-elevated);
      color: var(--accent);
      font-size: 12px;
    }
  }

  &__tier-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;

    h3 {
      font-size: 14px;
      font-weight: 700;
      color: var(--text-primary);
    }
  }

  &__tier-tag {
    display: inline-block;
    margin-top: 4px;
    font-size: 10px;
    color: var(--accent);
  }

  &__tier-kpis {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    font-size: 11px;
    color: var(--text-muted);
  }

  &__members {
    border-top: 1px solid var(--border);
    padding-top: 4px;
  }

  &__member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);

    &:last-child {
      border-bottom: none;
    }
  }

  &__member-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__member-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
  }

  &__member-date {
    font-size: 11px;
    color: var(--text-muted);
  }

  &__member-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  &__member-comm {
    color: var(--accent);
    font-size: 11px;
  }

  &__loading {
    text-align: center;
    padding: 16px;
    font-size: 13px;
    color: var(--text-muted);
  }
}
</style>
