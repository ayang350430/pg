<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import PageNavbar from '@/components/PageNavbar.vue'
import BrandLogo from '@/components/BrandLogo.vue'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'

const { t, locale } = useI18n()
const partnershipConfig = usePartnershipConfigStore()
const { toDisplay, moneyUnit, ensureRate } = usePartnershipMoney()

const tierRows = computed(() => partnershipConfig.tierList)

onMounted(async () => {
  await ensureRate()
  partnershipConfig.fetchConfig(true)
})

const ruleSections = computed(() => [
  { titleKey: 'partnership.rules.descTitle', items: ['partnership.rules.desc1'] },
  { titleKey: 'partnership.rules.calcTitle', items: ['partnership.rules.calc1', 'partnership.rules.calc2'] },
  { titleKey: 'partnership.rules.fraudTitle', items: ['partnership.rules.fraud1'] },
  { titleKey: 'partnership.rules.payTitle', items: [
    'partnership.rules.pay1',
    'partnership.rules.pay2',
    'partnership.rules.pay3',
    'partnership.rules.pay4',
  ] },
  { titleKey: 'partnership.rules.complianceTitle', items: ['partnership.rules.compliance1', 'partnership.rules.compliance2'] },
])

function formatCnyInt(n) {
  return Math.round(toDisplay(n)).toLocaleString(locale.value)
}

function formatProfit(tier) {
  const unit = moneyUnit.value
  if (tier.profitMax == null) {
    return t('partnership.rules.profitAbove', { min: `${formatCnyInt(tier.profitMin)} ${unit}` })
  }
  return t('partnership.rules.profitRange', {
    min: `${formatCnyInt(tier.profitMin)} ${unit}`,
    max: `${formatCnyInt(tier.profitMax)} ${unit}`,
  })
}
</script>

<template>
  <div class="partner-rules">
    <PageNavbar :title="t('partnership.rulesTitle')" />

    <section class="partner-rules__hero">
      <div class="partner-rules__hero-bg" aria-hidden="true" />
      <BrandLogo variant="wordmark" :height="36" class="partner-rules__logo" />
      <h2 class="partner-rules__hero-title">{{ t('partnership.heroTitle') }}</h2>
      <p class="partner-rules__hero-sub">{{ t('partnership.heroSub') }}</p>
    </section>

    <section class="partner-rules__card">
      <h3 class="partner-rules__card-title">{{ t('partnership.tableTitle') }}</h3>

      <div class="partner-rules__table-wrap">
        <table class="partner-rules__table">
          <thead>
            <tr>
              <th>{{ t('partnership.tableProfit') }}</th>
              <th>{{ t('partnership.tableMembers') }}</th>
              <th>{{ t('partnership.tableRate') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(tier, index) in tierRows" :key="index">
              <td>{{ formatProfit(tier) }}</td>
              <td>{{ tier.members }}</td>
              <td class="partner-rules__rate">{{ tier.rate }}%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-for="(section, index) in ruleSections"
      :key="index"
      class="partner-rules__card partner-rules__card--text"
    >
      <h3 class="partner-rules__card-title partner-rules__card-title--dot">
        {{ t(section.titleKey) }}
      </h3>
      <ul class="partner-rules__list">
        <li v-for="itemKey in section.items" :key="itemKey">{{ t(itemKey) }}</li>
      </ul>
    </section>
  </div>
</template>

<style scoped lang="scss">
.partner-rules {
  min-height: 100%;
  padding-bottom: calc(var(--bottom-nav-h) + 20px);
  background: var(--bg-secondary);

  &__hero {
    position: relative;
    margin: 12px 12px 0;
    padding: 28px 16px 24px;
    border-radius: 14px;
    overflow: hidden;
    text-align: center;
    background: var(--bg-card);
    border: 1px solid var(--border);
  }

  &__hero-bg {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(80% 70% at 20% 15%, rgba(123, 97, 199, 0.22), transparent 55%),
      radial-gradient(70% 60% at 85% 80%, rgba(155, 127, 232, 0.14), transparent 50%),
      linear-gradient(160deg, color-mix(in srgb, var(--bg-card) 88%, var(--accent-soft-bg)) 0%, var(--bg-card) 100%);
    pointer-events: none;
  }

  &__logo {
    position: relative;
    display: inline-flex;
    justify-content: center;
    margin-bottom: 12px;
  }

  &__hero-title {
    position: relative;
    font-size: 20px;
    font-weight: 800;
    color: var(--text-primary);
    margin-bottom: 6px;
    letter-spacing: 0.02em;
  }

  &__hero-sub {
    position: relative;
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
  }

  &__card {
    margin: 12px 12px 0;
    padding: 14px 12px;
    background: var(--bg-card);
    border-radius: 12px;
    border: 1px solid var(--border);

    &--text {
      padding-bottom: 16px;
    }
  }

  &__card-title {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 12px;

    &--dot::before {
      content: '';
      display: inline-block;
      width: 6px;
      height: 6px;
      margin-right: 8px;
      border-radius: 50%;
      background: var(--accent);
      vertical-align: middle;
    }
  }

  &__table-wrap {
    overflow-x: auto;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;

    th,
    td {
      padding: 10px 8px;
      text-align: center;
      border-bottom: 1px solid var(--border);
      color: var(--text-secondary);
    }

    th {
      color: var(--text-muted);
      font-weight: 600;
      white-space: nowrap;
    }
  }

  &__rate {
    color: var(--accent);
    font-weight: 700;
  }

  &__list {
    margin: 0;
    padding-left: 18px;
    color: var(--text-secondary);
    font-size: 13px;
    line-height: 1.65;

    li + li {
      margin-top: 8px;
    }
  }
}
</style>
