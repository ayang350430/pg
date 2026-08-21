<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElDatePicker } from 'element-plus'
import { adminApi } from '@/api/admin'
import { VChart } from '@/admin/echarts'
import { useAdminTheme } from '@/composables/useAdminTheme'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'
import 'vue-echarts/style.css'

const router = useRouter()
const { isDark } = useAdminTheme()
const { fmt, moneyUnit, ensureRate } = usePartnershipMoney()

const PRESETS = [
  { days: 7, label: '近 7 日' },
  { days: 14, label: '近 14 日' },
  { days: 30, label: '近 30 日' },
]

function shanghaiYmd(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function addDays(ymd, days) {
  const t = new Date(`${ymd}T12:00:00+08:00`).getTime() + days * 86400000
  return shanghaiYmd(new Date(t))
}

function lastNDays(days) {
  const to = shanghaiYmd()
  return [addDays(to, -(days - 1)), to]
}

const loading = ref(false)
const msg = ref('')
const dateRange = ref(lastNDays(14))
const stats = ref({
  userCount: 0,
  totalRecharge: 0,
  todaySignups: 0,
  pendingDeposits: 0,
  from: '',
  to: '',
  dailySignups: [],
})

const today = shanghaiYmd()

const dateShortcuts = PRESETS.map((item) => ({
  text: item.label,
  value: () => lastNDays(item.days),
}))

const activePreset = computed(() => {
  const [from, to] = dateRange.value || []
  if (!from || to !== today) return 0
  return PRESETS.find((item) => addDays(to, -(item.days - 1)) === from)?.days || 0
})

const chartTitle = computed(() => {
  const from = stats.value.from || dateRange.value?.[0] || ''
  const to = stats.value.to || dateRange.value?.[1] || ''
  if (from && to) return `${from} 至 ${to}`
  return '按注册日统计'
})

const kpiCards = computed(() => [
  { key: 'recharge', label: '总充值金额', value: fmt(stats.value.totalRecharge), unit: moneyUnit.value, gold: true },
  { key: 'users', label: '用户数', value: Number(stats.value.userCount).toLocaleString('zh-CN'), unit: '人' },
  { key: 'today', label: '今日新增', value: Number(stats.value.todaySignups).toLocaleString('zh-CN'), unit: '人' },
  { key: 'pending', label: '待确认充值', value: Number(stats.value.pendingDeposits).toLocaleString('zh-CN'), unit: '笔', link: true },
])

const chartOption = computed(() => {
  const dark = isDark.value
  const series = stats.value.dailySignups || []
  const axis = dark ? '#8b93a7' : '#6b7280'
  const split = dark ? 'rgba(255,255,255,0.06)' : '#eef0f3'
  const line = dark ? 'rgba(255,255,255,0.12)' : '#e5e7eb'
  return {
    color: ['#e0b83a'],
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: dark ? '#1c2330' : '#ffffff',
      borderColor: dark ? 'rgba(255,255,255,0.1)' : '#e5e7eb',
      textStyle: { color: dark ? '#eef1f6' : '#1a1f2a', fontSize: 12 },
    },
    grid: { left: 44, right: 18, top: 28, bottom: 36, containLabel: false },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: series.map((d) => String(d.day || '').slice(5)),
      axisLine: { lineStyle: { color: line } },
      axisTick: { show: false },
      axisLabel: { color: axis, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: split } },
      axisLabel: { color: axis, fontSize: 11 },
    },
    series: [{
      name: '新增用户',
      type: 'line',
      smooth: true,
      symbol: 'circle',
      symbolSize: 8,
      showSymbol: series.length <= 16,
      lineStyle: { width: 2.4, color: '#e0b83a' },
      itemStyle: { color: '#e0b83a', borderColor: dark ? '#161b24' : '#fff', borderWidth: 1.5 },
      areaStyle: {
        color: {
          type: 'linear',
          x: 0,
          y: 0,
          x2: 0,
          y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(224, 184, 58, 0.38)' },
            { offset: 1, color: 'rgba(224, 184, 58, 0.02)' },
          ],
        },
      },
      data: series.map((d) => Number(d.count) || 0),
    }],
  }
})

function disabledDate(date) {
  const ymd = shanghaiYmd(date)
  if (ymd > today) return true
  const min = addDays(today, -89)
  return ymd < min
}

async function load() {
  loading.value = true
  msg.value = ''
  try {
    await ensureRate()
    const [from, to] = dateRange.value || lastNDays(14)
    const res = await adminApi.dashboard.get({ from, to })
    stats.value = {
      userCount: Number(res.data?.userCount) || 0,
      totalRecharge: Number(res.data?.totalRecharge) || 0,
      todaySignups: Number(res.data?.todaySignups) || 0,
      pendingDeposits: Number(res.data?.pendingDeposits) || 0,
      from: res.data?.from || from,
      to: res.data?.to || to,
      dailySignups: res.data?.dailySignups || [],
    }
    if (res.data?.from && res.data?.to) dateRange.value = [res.data.from, res.data.to]
  } catch (e) {
    msg.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function applyPreset(days) {
  dateRange.value = lastNDays(days)
  load()
}

function onRangeChange(val) {
  if (!val || val.length !== 2) {
    dateRange.value = lastNDays(14)
  }
  load()
}

function onKpiClick(item) {
  if (item.key === 'pending') router.push('/admin/deposits')
}

onMounted(load)
</script>

<template>
  <div class="admin-page admin-dash">
    <header class="admin-dash__head">
      <div>
        <h2 class="admin-page__title">数据中心</h2>
        <p class="admin-page__subtitle">全站充值、用户规模与每日新增走势</p>
      </div>
      <button type="button" class="btn btn--ghost btn--sm" :disabled="loading" @click="load">
        {{ loading ? '刷新中…' : '刷新' }}
      </button>
    </header>

    <p v-if="msg" class="admin-page__msg">{{ msg }}</p>

    <div class="admin-dash__kpi">
      <article
        v-for="item in kpiCards"
        :key="item.key"
        class="card admin-dash__kpi-card"
        :class="{
          'admin-dash__kpi-card--gold': item.gold,
          'admin-dash__kpi-card--link': item.link,
        }"
        @click="onKpiClick(item)"
      >
        <span>{{ item.label }}</span>
        <strong>
          {{ item.value }}
          <small>{{ item.unit }}</small>
        </strong>
      </article>
    </div>

    <section class="card admin-dash__chart">
      <header class="admin-dash__section-head">
        <div>
          <h3>新增用户</h3>
          <span>{{ chartTitle }}</span>
        </div>
        <div class="admin-dash__filters">
          <button
            v-for="item in PRESETS"
            :key="item.days"
            type="button"
            class="btn btn--ghost btn--sm"
            :class="{ active: activePreset === item.days }"
            @click="applyPreset(item.days)"
          >
            {{ item.label }}
          </button>
          <ElDatePicker
            v-model="dateRange"
            type="daterange"
            unlink-panels
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            :clearable="false"
            :disabled-date="disabledDate"
            :shortcuts="dateShortcuts"
            :teleported="true"
            @change="onRangeChange"
          />
        </div>
      </header>
      <div v-if="loading && !stats.dailySignups.length" class="admin-dash__empty">加载中…</div>
      <div v-else class="admin-dash__chart-box">
        <VChart :option="chartOption" autoresize />
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-dash {
  max-width: 1120px;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 4px;
  }

  &__kpi {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }

  &__kpi-card {
    padding: 16px 18px !important;
    display: flex;
    flex-direction: column;
    gap: 8px;

    span {
      font-size: 12px;
      color: var(--adm-text-3);
    }

    strong {
      font-size: 22px;
      font-weight: 700;
      color: var(--adm-text);
      letter-spacing: -0.03em;

      small {
        margin-left: 4px;
        font-size: 12px;
        font-weight: 500;
        color: var(--adm-text-3);
      }
    }

    &--gold strong {
      color: var(--adm-gold-bright, #f0c14b);
    }

    &--link {
      cursor: pointer;
    }
  }

  &__chart {
    margin-bottom: 16px;
    padding: 18px 20px !important;
  }

  &__section-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;

    h3 {
      margin: 0 0 4px;
      font-size: 15px;
    }

    span {
      font-size: 12px;
      color: var(--adm-text-3);
    }
  }

  &__filters {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;

    .btn.active {
      background: var(--adm-accent-dim, rgba(212, 160, 23, 0.16));
      border-color: rgba(212, 160, 23, 0.4);
      color: var(--adm-filter-active-text, var(--adm-gold-bright, #f0c14b));
    }

    :deep(.el-date-editor) {
      width: 260px;
      max-width: 100%;
    }
  }

  &__chart-box {
    width: 100%;
    height: 280px;
  }

  &__empty {
    text-align: center;
    color: var(--adm-text-3);
    padding: 28px 12px;
    font-size: 13px;
  }
}

@media (max-width: 900px) {
  .admin-dash__kpi {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
