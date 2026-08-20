<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import api from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import { copyToClipboard } from '@/utils/clipboard'
import { buildRegisterInviteLink } from '@/utils/publicSiteUrl'
import { formatCommissionRateLabel } from '@/utils/partnershipCommission'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'

const { t } = useI18n()
const auth = useAuthStore()
const partnershipConfig = usePartnershipConfigStore()
const { fmt, ensureRate } = usePartnershipMoney()
const tab = ref(0)
const team = ref(null)
const copiedLink = ref(false)
const copiedCode = ref(false)
const loading = ref(true)

const inviteCode = computed(() => auth.user?.inviteCode || '')
const link = computed(() => buildRegisterInviteLink(inviteCode.value))

const tabItems = [
  { id: 0, labelKey: 'invite.tabLink', icon: 'link' },
  { id: 1, labelKey: 'invite.tabTeam', icon: 'users' },
]

const pyramidTiers = [
  { key: 'tier1', labelKey: 'invite.tier1', tone: 'l1', slots: 2 },
  { key: 'tier2', labelKey: 'invite.tier2', tone: 'l2', slots: 4 },
  { key: 'tier3', labelKey: 'invite.tier3', tone: 'l3', slots: 8 },
]

const teamTiers = [
  { key: 'tier1', labelKey: 'invite.tier1', tone: 'l1' },
  { key: 'tier2', labelKey: 'invite.tier2', tone: 'l2' },
  { key: 'tier3', labelKey: 'invite.tier3', tone: 'l3' },
]

const inviteSteps = [
  { key: 'step1' },
  { key: 'step2' },
  { key: 'step3' },
]

const summaryCards = computed(() => {
  const s = team.value?.summary
  const e = team.value?.earnings
  return [
    { key: 'count', labelKey: 'invite.count', value: String(s?.count || 0), unit: t('invite.people') },
    { key: 'recharge', labelKey: 'invite.recharge', value: fmt(s?.totalRecharge), highlight: true },
    { key: 'bet', labelKey: 'invite.totalBet', value: fmt(s?.totalBet) },
    { key: 'commission', labelKey: 'invite.rebatesTotal', value: fmt(e?.rebatesTotal), highlight: true },
  ]
})

const hasTeam = computed(() => (team.value?.summary?.count || 0) > 0)

function tierData(key) {
  return team.value?.[key] || { count: 0, totalRecharge: 0, totalBet: 0, members: [] }
}

onMounted(async () => {
  loading.value = true
  await ensureRate()
  if (!partnershipConfig.loaded) {
    await partnershipConfig.fetchConfig().catch(() => {})
  }

  if (auth.isLoggedIn) {
    try {
      await auth.fetchProfile()
    } catch { /* ignore */ }

    try {
      const teamRes = await api.getReferralTeam()
      team.value = teamRes.data
      if (teamRes.data?.partnershipConfig) {
        partnershipConfig.applyConfig(teamRes.data.partnershipConfig)
      }
    } catch { /* ignore */ }
  }

  loading.value = false
})

async function copyText(text, type) {
  if (!text) return
  const ok = await copyToClipboard(text)
  if (!ok) return
  if (type === 'code') {
    copiedCode.value = true
    setTimeout(() => { copiedCode.value = false }, 2000)
  } else {
    copiedLink.value = true
    setTimeout(() => { copiedLink.value = false }, 2000)
  }
}

function copyLink() {
  copyText(link.value, 'link')
}

function copyCode() {
  copyText(auth.user?.inviteCode, 'code')
}
</script>

<template>
  <div class="invite-hub">
    <header class="invite-hub__hero">
      <div class="invite-hub__hero-bg" aria-hidden="true" />
      <span class="invite-hub__hero-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M4.5 11h15v8.25a1.75 1.75 0 0 1-1.75 1.75H6.25A1.75 1.75 0 0 1 4.5 19.25V11z" stroke="currentColor" stroke-width="1.6" />
          <path d="M3.5 8.25h17v2.75h-17V8.25zM12 8.25v13" stroke="currentColor" stroke-width="1.6" />
          <path d="M12 8.25c-1.9 0-3.4-1-3.4-2.25S10.2 4 12 5.9C13.8 4 15.4 4.75 15.4 6S13.9 8.25 12 8.25z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
      </span>
      <h1 class="invite-hub__hero-title">{{ t('invite.title') }}</h1>
      <p class="invite-hub__hero-sub">{{ t('invite.subtitle') }}</p>
    </header>

    <section class="invite-hub__pyramid" aria-label="referral tiers">
      <div class="invite-hub__pyramid-you">
        <span class="invite-hub__pyramid-avatar invite-hub__pyramid-avatar--self" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="8" r="3.1" stroke="currentColor" stroke-width="1.6" />
            <path d="M5.8 19c1.5-3 3.8-4.5 6.2-4.5s4.7 1.5 6.2 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
        <span>{{ t('invite.you') }}</span>
      </div>
      <div class="invite-hub__pyramid-line" aria-hidden="true" />
      <div
        v-for="tier in pyramidTiers"
        :key="tier.key"
        class="invite-hub__pyramid-tier"
        :class="`invite-hub__pyramid-tier--${tier.tone}`"
      >
        <div class="invite-hub__pyramid-bar">
          <span class="invite-hub__pyramid-label">{{ t(tier.labelKey) }}</span>
          <div class="invite-hub__pyramid-icons" aria-hidden="true">
            <span
              v-for="n in tier.slots"
              :key="n"
              class="invite-hub__pyramid-avatar"
            >
              <svg viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="8" r="3.1" stroke="currentColor" stroke-width="1.6" />
                <path d="M5.8 19c1.5-3 3.8-4.5 6.2-4.5s4.7 1.5 6.2 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </section>

    <div class="invite-hub__tabs">
      <button
        v-for="item in tabItems"
        :key="item.id"
        type="button"
        class="invite-hub__tab"
        :class="{ 'invite-hub__tab--active': tab === item.id }"
        @click="tab = item.id"
      >
        <span class="invite-hub__tab-icon" aria-hidden="true">
          <svg v-if="item.icon === 'link'" viewBox="0 0 24 24" fill="none">
            <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            <path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07L13.3 18.76" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none">
            <circle cx="9" cy="8" r="2.6" stroke="currentColor" stroke-width="1.6" />
            <path d="M4.5 18c1.2-2.4 2.9-3.6 4.5-3.6s3.3 1.2 4.5 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="16.5" cy="8.5" r="2.1" stroke="currentColor" stroke-width="1.6" />
            <path d="M15 14.2c1.5.2 2.8 1.2 3.8 3.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
        <span>{{ t(item.labelKey) }}</span>
      </button>
    </div>

    <section v-if="tab === 0" class="invite-hub__panel">
      <p class="invite-hub__desc">{{ t('invite.linkDesc') }}</p>

      <div class="invite-hub__code-card">
        <div class="invite-hub__code-main">
          <p class="invite-hub__label">{{ t('invite.code') }}</p>
          <p class="invite-hub__code-value">
            <!-- {{ auth.user?.inviteCode || (loading ? '...' : '—') }} -->
          </p>
        </div>
        <button
          type="button"
          class="invite-hub__btn invite-hub__btn--gold"
          :disabled="!auth.user?.inviteCode"
          @click="copyCode"
        >
          {{ copiedCode ? t('common.copied') : t('invite.copyCode') }}
        </button>
      </div>

      <div class="invite-hub__link-card">
        <p class="invite-hub__label">{{ t('invite.linkLabel') }}</p>
        <div class="invite-hub__link-field">
          <code v-if="link">{{ link }}</code>
          <code v-else-if="loading" class="invite-hub__placeholder">{{ t('common.loading') }}</code>
          <code v-else class="invite-hub__placeholder">{{ t('invite.linkEmpty') }}</code>
        </div>
        <button
          type="button"
          class="invite-hub__btn invite-hub__btn--gold invite-hub__btn--block"
          :disabled="!link"
          @click="copyLink"
        >
          {{ copiedLink ? t('common.copied') : t('invite.copyLink') }}
        </button>
      </div>

      <div class="invite-hub__steps">
        <h3 class="invite-hub__section-title">{{ t('invite.howItWorks') }}</h3>
        <div class="invite-hub__steps-grid">
          <div v-for="(step, index) in inviteSteps" :key="step.key" class="invite-hub__step">
            <span class="invite-hub__step-num">{{ index + 1 }}</span>
            <p>{{ t(`invite.${step.key}`) }}</p>
          </div>
        </div>
      </div>

      <div class="invite-hub__rules">
        <h3 class="invite-hub__section-title">{{ t('invite.rewardRules') }}</h3>
        <ul>
          <li>{{ t('invite.rule1') }}</li>
          <li>{{ t('invite.rule2', { range: partnershipConfig.commissionRateRange }) }}</li>
          <li>{{ t('invite.rule3') }}</li>
        </ul>
      </div>
    </section>

    <section v-else class="invite-hub__panel">
      <p v-if="loading" class="invite-hub__loading">{{ t('common.loading') }}</p>

      <template v-else>
        <div class="invite-hub__stats-grid">
          <div
            v-for="card in summaryCards"
            :key="card.key"
            class="invite-hub__stat"
            :class="{ 'invite-hub__stat--gold': card.highlight }"
          >
            <p class="invite-hub__stat-label">{{ t(card.labelKey) }}</p>
            <p class="invite-hub__stat-value">
              {{ card.value }}
              <small v-if="card.unit">{{ card.unit }}</small>
            </p>
          </div>
        </div>

        <p v-if="team?.earnings" class="invite-hub__commission-hint">
          {{ t('invite.commissionHint', {
            rate: formatCommissionRateLabel(team.earnings, partnershipConfig.commissionRateRange),
            est: fmt(team.earnings.totalCommissionEst ?? team.earnings.tier1CommissionEst),
          }) }}
        </p>

        <EmptyState
          v-if="!hasTeam"
          variant="invite"
          :text="t('invite.empty')"
          :action-label="t('invite.tabLink')"
          @action="tab = 0"
        />

        <div
          v-for="tier in teamTiers"
          :key="tier.key"
          class="invite-hub__tier-card"
          :class="`invite-hub__tier-card--${tier.tone}`"
        >
          <div class="invite-hub__tier-head">
            <h3>{{ t(tier.labelKey) }}</h3>
            <span class="invite-hub__tier-badge">{{ tierData(tier.key).count }} {{ t('invite.people') }}</span>
          </div>
          <div class="invite-hub__tier-stats">
            <span>{{ t('invite.recharge') }}: {{ fmt(tierData(tier.key).totalRecharge) }}</span>
            <span>{{ t('invite.totalBet') }}: {{ fmt(tierData(tier.key).totalBet) }}</span>
          </div>

          <div v-if="tierData(tier.key).members?.length" class="invite-hub__members">
            <div
              v-for="m in tierData(tier.key).members"
              :key="m.userId || m.username"
              class="invite-hub__member"
            >
              <div class="invite-hub__member-main">
                <span class="invite-hub__member-name">{{ m.username }}</span>
                <span class="invite-hub__member-date">{{ m.createdAt }}</span>
              </div>
              <span class="invite-hub__member-money">{{ fmt(m.totalRecharge) }}</span>
            </div>
          </div>
          <p v-else class="invite-hub__tier-empty">{{ t('invite.tierEmpty') }}</p>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped lang="scss">
.invite-hub {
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

  &__pyramid {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 16px 14px;
    margin-bottom: 12px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__pyramid-you {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--text-secondary, #666);
    margin-bottom: 8px;
  }

  &__pyramid-line {
    width: 2px;
    height: 14px;
    margin: 0 auto 8px;
    background: linear-gradient(180deg, var(--accent), #e5e5e5);
    border-radius: 1px;
  }

  &__pyramid-tier {
    margin-bottom: 8px;
    &:last-child { margin-bottom: 0; }
  }

  &__pyramid-bar {
    border-radius: 10px;
    padding: 10px 12px;
    text-align: center;
  }

  &__pyramid-tier--l1 .invite-hub__pyramid-bar {
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.35);
  }

  &__pyramid-tier--l2 .invite-hub__pyramid-bar {
    background: var(--accent-soft-bg-2);
    border: 1px solid rgba(123, 97, 199, 0.22);
  }

  &__pyramid-tier--l3 .invite-hub__pyramid-bar {
    background: #f5f5f5;
    border: 1px solid var(--border, #e8e8e8);
  }

  &__pyramid-label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary, #444);
    margin-bottom: 8px;
  }

  &__pyramid-icons {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__pyramid-avatar {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #fff;
    border: 1px solid rgba(123, 97, 199, 0.25);
    color: var(--accent-gold);
    display: inline-flex;
    align-items: center;
    justify-content: center;

    svg { width: 14px; height: 14px; display: block; }

    &--self {
      width: 36px;
      height: 36px;
      background: var(--accent-soft-bg);
      border-color: rgba(123, 97, 199, 0.4);

      svg { width: 18px; height: 18px; }
    }
  }

  &__tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  &__tab {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 11px 10px;
    border-radius: 12px;
    border: 1px solid var(--border, #e5e5e5);
    background: var(--bg-card, #fff);
    font-size: 13px;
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

  &__panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__desc {
    font-size: 13px;
    color: var(--text-secondary, #666);
    text-align: center;
    padding: 0 4px;
  }

  &__code-card,
  &__link-card,
  &__steps,
  &__rules,
  &__tier-card {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 14px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__code-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 3px solid var(--accent-gold);
  }

  &__label {
    font-size: 12px;
    color: var(--text-muted, #999);
    margin-bottom: 6px;
  }

  &__code-value {
    font-size: 22px;
    font-weight: 800;
    letter-spacing: 2px;
    color: var(--accent-gold);
  }

  &__link-field {
    margin-bottom: 12px;

    code {
      display: block;
      width: 100%;
      min-height: 48px;
      padding: 12px;
      font-size: 12px;
      line-height: 1.45;
      word-break: break-all;
      color: var(--text-primary, #333);
      background: var(--bg-elevated, #f7f7f7);
      border: 1px solid var(--border, #e8e8e8);
      border-radius: 10px;
    }
  }

  &__placeholder {
    color: var(--text-muted, #999) !important;
  }

  &__btn {
    padding: 10px 16px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;

    &--gold {
      background: var(--accent-gradient-vertical);
      color: #fff;
      border: none;
    }

    &--block { width: 100%; }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  &__section-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary, #333);
    margin-bottom: 12px;
  }

  &__steps-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  &__step {
    text-align: center;
    padding: 14px 8px 12px;
    border-radius: 10px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.2);
    position: relative;

    p {
      font-size: 11px;
      color: var(--text-secondary, #666);
      line-height: 1.4;
      margin-top: 8px;
    }
  }

  &__step-num {
    display: inline-flex;
    width: 22px;
    height: 22px;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    background: var(--accent-gold);
  }

  &__rules {
    ul {
      margin: 0;
      padding-left: 18px;
      font-size: 13px;
      color: var(--text-secondary, #666);
      line-height: 1.6;

      li + li { margin-top: 8px; }
    }
  }

  &__loading {
    text-align: center;
    padding: 32px 16px;
    font-size: 14px;
    color: var(--text-muted, #888);
  }

  &__stats-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  &__stat {
    background: var(--bg-card, #fff);
    border-radius: 12px;
    padding: 12px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
    border: 1px solid var(--border, #f0f0f0);

    &--gold {
      border-color: rgba(123, 97, 199, 0.35);
      background: var(--accent-soft-bg-3);
    }
  }

  &__stat-label {
    font-size: 11px;
    color: var(--text-muted, #999);
    margin-bottom: 6px;
  }

  &__stat-value {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary, #222);

    small {
      font-size: 11px;
      font-weight: 500;
      color: var(--text-muted, #888);
      margin-left: 2px;
    }
  }

  &__stat--gold &__stat-value {
    color: var(--accent-gold);
  }

  &__commission-hint {
    font-size: 12px;
    color: var(--text-secondary, #666);
    padding: 10px 12px;
    background: var(--bg-card, #fff);
    border-radius: 10px;
    border: 1px dashed var(--border, #e5e5e5);
    line-height: 1.5;
  }

  &__tier-card {
    border-top: 3px solid #d1d5db;

    &--l1 { border-top-color: var(--accent); }
    &--l2 { border-top-color: var(--accent-tier-2); }
    &--l3 { border-top-color: #cfcfcf; }
  }

  &__tier-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;

    h3 {
      font-size: 15px;
      font-weight: 700;
      color: var(--text-primary, #333);
    }
  }

  &__tier-badge {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 10px;
    background: var(--accent-soft-bg);
    color: var(--accent-muted);
  }

  &__tier-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 12px;
    color: var(--text-muted, #888);
    margin-bottom: 10px;
  }

  &__members {
    border-top: 1px solid var(--border, #f0f0f0);
    padding-top: 8px;
  }

  &__member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border, #f5f5f5);

    &:last-child { border-bottom: none; }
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
    color: var(--text-primary, #333);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__member-date {
    font-size: 11px;
    color: var(--text-muted, #aaa);
  }

  &__member-money {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--accent-gold);
  }

  &__tier-empty {
    font-size: 12px;
    color: var(--text-muted, #aaa);
    padding: 8px 0 2px;
  }
}
</style>
