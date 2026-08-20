<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'
import api from '@/api'
import { PARTNERSHIP_SEEN_KEY } from '@/data/partnershipPlan'
import { memberOverviewForTab, membersForTab, isActiveMember, monthNewValidMembers } from '@/utils/partnershipTeam'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'

const router = useRouter()
const { t } = useI18n()
const auth = useAuthStore()
const partnershipConfig = usePartnershipConfigStore()
const { fmt, ensureRate } = usePartnershipMoney()

const tab = ref('all')
const loading = ref(true)
const team = ref(null)
const overviewOpen = ref(true)
const listOpen = ref(true)
const filterMonthNewValid = ref(false)
const listSectionRef = ref(null)

const tabs = [
  { id: 'all', labelKey: 'partnership.tabAll' },
  { id: 'direct', labelKey: 'partnership.tabDirect' },
  { id: 'team', labelKey: 'partnership.tabTeam' },
]

const overview = computed(() => memberOverviewForTab(team.value, tab.value))

const overviewRows = computed(() => [
  [
    { key: 'count', labelKey: 'partnership.members.subordinateCount', value: String(overview.value.count) },
    { key: 'monthRegister', labelKey: 'partnership.monthRegister', value: String(overview.value.monthRegister) },
    { key: 'monthActive', labelKey: 'partnership.members.monthActiveUsers', value: String(overview.value.monthActive) },
  ],
  [
    { key: 'monthNewValid', labelKey: 'partnership.members.monthNewValid', value: String(overview.value.monthNewValid), link: true },
    { key: 'todayRegister', labelKey: 'partnership.members.todayRegister', value: String(overview.value.todayRegister) },
    { key: 'todayActive', labelKey: 'partnership.members.todayActive', value: String(overview.value.todayActive) },
  ],
  [
    { key: 'monthDeposit', labelKey: 'partnership.members.monthDeposit', value: fmt(overview.value.monthDeposit) },
    { key: 'todayDeposit', labelKey: 'partnership.members.todayDeposit', value: fmt(overview.value.todayDeposit) },
  ],
])

const memberList = computed(() => {
  const base = membersForTab(team.value, tab.value)
  if (!filterMonthNewValid.value) return base
  return monthNewValidMembers(base, {
    activeRechargeMin: partnershipConfig.activeRechargeMin,
    activeBetMin: partnershipConfig.activeBetMin,
  })
})

function toggleMonthNewValidFilter() {
  filterMonthNewValid.value = !filterMonthNewValid.value
  listOpen.value = true
  nextTick(() => {
    listSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  })
}

function exitHall() {
  router.push('/profile')
}

function tierLabel(member) {
  const tier = Number(member.tier) || 1
  if (tier === 1) return t('partnership.tabDirect')
  return t('partnership.tabTeam')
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

watch(tab, () => {
  filterMonthNewValid.value = false
})

onMounted(async () => {
  localStorage.setItem(PARTNERSHIP_SEEN_KEY, '1')
  if (!partnershipConfig.loaded) {
    await partnershipConfig.fetchConfig(true).catch(() => {})
  }
  if (auth.isLoggedIn) await loadTeam()
  else loading.value = false
})
</script>

<template>
  <div class="partner-members">
    <header class="partner-members__nav">
      <button type="button" class="partner-members__nav-btn" @click="exitHall">
        {{ t('partnership.exit') }}
      </button>
      <h1 class="partner-members__nav-title">{{ t('partnership.navMembers') }}</h1>
      <span class="partner-members__nav-spacer" aria-hidden="true" />
    </header>

    <div class="partner-members__seg">
      <button
        v-for="item in tabs"
        :key="item.id"
        type="button"
        class="partner-members__seg-btn"
        :class="{ 'partner-members__seg-btn--active': tab === item.id }"
        @click="tab = item.id"
      >
        {{ t(item.labelKey) }}
      </button>
    </div>

    <section class="partner-members__panel card">
      <button
        type="button"
        class="partner-members__panel-head"
        @click="overviewOpen = !overviewOpen"
      >
        <h2>
          <span class="partner-members__bar" aria-hidden="true" />
          {{ t('partnership.members.overviewTitle') }}
        </h2>
        <span class="partner-members__chevron" :class="{ 'partner-members__chevron--open': overviewOpen }" aria-hidden="true">›</span>
      </button>

      <div v-show="overviewOpen" class="partner-members__overview">
        <div
          v-for="(row, rowIndex) in overviewRows"
          :key="rowIndex"
          class="partner-members__overview-row"
          :class="{ 'partner-members__overview-row--two': row.length === 2 }"
        >
          <div v-for="cell in row" :key="cell.key" class="partner-members__stat">
            <p class="partner-members__stat-label">{{ t(cell.labelKey) }}</p>
            <p class="partner-members__stat-value">{{ cell.value }}</p>
            <button
              v-if="cell.link"
              type="button"
              class="partner-members__stat-link"
              :class="{ 'partner-members__stat-link--active': filterMonthNewValid }"
              @click="toggleMonthNewValidFilter"
            >
              {{ filterMonthNewValid ? t('partnership.members.clearFilter') : t('partnership.members.clickView') }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section ref="listSectionRef" class="partner-members__panel card">
      <button
        type="button"
        class="partner-members__panel-head"
        @click="listOpen = !listOpen"
      >
        <h2>
          <span class="partner-members__bar" aria-hidden="true" />
          {{ t('partnership.members.listTitle') }}
        </h2>
        <span class="partner-members__chevron" :class="{ 'partner-members__chevron--open': listOpen }" aria-hidden="true">›</span>
      </button>

      <div v-show="listOpen" class="partner-members__list">
        <p v-if="filterMonthNewValid" class="partner-members__filter-hint">
          {{ t('partnership.members.filterMonthNewValidHint') }} · {{ memberList.length }}
        </p>
        <p v-if="loading" class="partner-members__empty">{{ t('common.loading') }}</p>
        <p v-else-if="!memberList.length" class="partner-members__empty">{{ t('partnership.members.emptyList') }}</p>
        <article
          v-for="member in memberList"
          :key="member.userId || member.username"
          class="partner-members__item"
        >
          <div class="partner-members__item-main">
            <span class="partner-members__avatar">{{ (member.username || '?').slice(0, 1).toUpperCase() }}</span>
            <div>
              <strong>{{ member.username }}</strong>
              <p>{{ member.createdAt || '—' }}</p>
            </div>
          </div>
          <div class="partner-members__item-meta">
            <span class="partner-members__tier">{{ tierLabel(member) }}</span>
            <span class="partner-members__money">
              {{ t('partnership.members.rechargeShort') }} {{ fmt(member.totalRecharge) }}
            </span>
            <span class="partner-members__money">
              {{ t('partnership.members.betShort') }} {{ fmt(member.totalBet) }}
            </span>
            <span
              v-if="isActiveMember(member, {
                activeRechargeMin: partnershipConfig.activeRechargeMin,
                activeBetMin: partnershipConfig.activeBetMin,
              })"
              class="partner-members__valid"
            >
              {{ t('partnership.members.validMember') }}
            </span>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.partner-members {
  min-height: 100%;
  padding-bottom: 16px;
  background: var(--bg-secondary);

  .card {
    margin: 10px 12px 0;
    padding: 0;
    background: var(--bg-card);
    border-radius: 12px;
    border: 1px solid var(--border);
    overflow: hidden;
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

  &__nav-btn {
    justify-self: start;
    border: none;
    background: none;
    color: var(--text-muted);
    font-size: 13px;
    cursor: pointer;
    padding: 4px 0;
  }

  &__nav-title {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
    text-align: center;
  }

  &__nav-spacer {
    justify-self: end;
    width: 36px;
  }

  &__seg {
    display: flex;
    margin: 10px 12px 0;
    padding: 3px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 999px;
    gap: 2px;
  }

  &__seg-btn {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 13px;
    font-weight: 600;
    padding: 8px 6px;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;

    &--active {
      color: #fff;
      background: var(--accent-gradient-vertical);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent) 35%, transparent);
    }
  }

  &__panel-head {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px;
    border: none;
    background: transparent;
    cursor: pointer;
    text-align: left;

    h2 {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 700;
      color: var(--text-primary);
    }
  }

  &__bar {
    width: 3px;
    height: 14px;
    border-radius: 2px;
    background: var(--accent-gradient-vertical);
    flex-shrink: 0;
  }

  &__chevron {
    color: var(--text-muted);
    font-size: 18px;
    line-height: 1;
    transform: rotate(90deg);
    transition: transform 0.15s;

    &--open {
      transform: rotate(-90deg);
    }
  }

  &__overview {
    padding: 0 12px 12px;
  }

  &__overview-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 8px;

    &:first-child {
      margin-top: 0;
    }

    &--two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  &__stat {
    min-height: 58px;
    padding: 8px 6px;
    border-radius: 8px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
  }

  &__stat-label {
    font-size: 10px;
    line-height: 1.35;
    color: var(--text-muted);
    min-height: 28px;
  }

  &__stat-value {
    margin-top: 4px;
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
  }

  &__stat-link {
    margin-top: 2px;
    padding: 0;
    border: none;
    background: none;
    color: var(--accent);
    font-size: 10px;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 2px;

    &--active {
      color: var(--text-primary);
      font-weight: 600;
    }
  }

  &__filter-hint {
    margin: 0 0 8px;
    padding: 6px 10px;
    border-radius: 8px;
    font-size: 11px;
    color: var(--accent);
    background: var(--accent-soft-bg);
  }

  &__list {
    padding: 0 12px 12px;
  }

  &__empty {
    padding: 20px 8px;
    text-align: center;
    font-size: 13px;
    color: var(--text-muted);
  }

  &__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
    border-top: 1px solid var(--border);

    &:first-child {
      border-top: none;
    }
  }

  &__item-main {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;

    strong {
      display: block;
      font-size: 14px;
      color: var(--text-primary);
    }

    p {
      margin-top: 2px;
      font-size: 11px;
      color: var(--text-muted);
    }
  }

  &__avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, var(--bg-elevated));
    flex-shrink: 0;
  }

  &__item-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    font-size: 11px;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  &__money {
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
    font-weight: 600;
  }

  &__tier {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10px;
    color: var(--accent);
    background: var(--accent-soft-bg);
  }

  &__valid {
    color: #2ecc71;
    font-size: 10px;
  }
}
</style>
