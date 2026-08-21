<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElPagination } from 'element-plus'
import { adminApi } from '@/api/admin'
import { useAdminStore } from '@/stores/admin'
import { usePartnershipConfigStore } from '@/stores/partnershipConfig'
import { formatCommissionRateLabel } from '@/utils/partnershipCommission'
import { partnershipCommissionTiers as DEFAULT_TIERS } from '@/data/partnershipPlan'
import { isActiveMember } from '@/utils/partnershipTeam'
import { usePartnershipMoney } from '@/composables/usePartnershipMoney'
import { formatAdminTime } from '@/utils/datetime'

const adminStore = useAdminStore()
const partnershipConfig = usePartnershipConfigStore()
const { fmt, fmtNum, moneyUnit, ensureRate } = usePartnershipMoney()

const loading = ref(false)
const msg = ref('')
const team = ref(null)
const searchQ = ref('')
const searchResults = ref([])
const agentPage = ref(1)
const agentPageSize = ref(20)
const agentTotal = ref(0)
const agentsLoading = ref(false)
let agentSearchSeq = 0
const selectedUserId = ref('')
const rulesOpen = ref(false)
const financeOpen = ref(true)
const tierDraft = ref([])
const tierEditing = ref(false)
const tierSaving = ref(false)
const tierMsg = ref('')

function defaultSettleMonth() {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const settleMonth = ref(defaultSettleMonth())
const settlePreview = ref(null)
const settleLoading = ref(false)
const settlePaying = ref(false)
const settlePayingAll = ref(false)
const settleMsg = ref('')
const settleMsgOk = ref(false)
const teamDeposits = ref([])
const teamDepositsLoading = ref(false)

const depositStatusLabel = {
  pending: '待确认',
  completed: '已完成',
  expired: '已过期',
  rejected: '已拒绝',
}

const depositMethodLabel = {
  usdt: 'USDT',
  cny_qrcode: '扫码(CNY)',
  cny_merchant: '商户(CNY)',
}

const isAdmin = computed(() => adminStore.admin?.role === 'admin')

const boundRootIds = computed(() => {
  const ids = adminStore.admin?.linkedUserIds?.length
    ? adminStore.admin.linkedUserIds
    : (adminStore.admin?.linkedUserId ? [adminStore.admin.linkedUserId] : [])
  return ids.map((id) => Number(id)).filter((id) => id > 0)
})

const tierDefs = [
  { key: 'tier1', label: '一级下级（直属）', rate: '计入团队业绩', accent: 'gold' },
  { key: 'tier2', label: '二级下级', rate: '仅统计', accent: 'blue' },
  { key: 'tier3', label: '三级下级', rate: '仅统计', accent: 'purple' },
]

const visibleTiers = computed(() => {
  if (!team.value) return []
  return tierDefs.filter((t) => {
    const data = team.value[t.key]
    return (data?.count || 0) > 0 || (data?.members?.length || 0) > 0
  })
})

const commissionPct = computed(() => formatCommissionRateLabel(team.value?.earnings, partnershipConfig.commissionRateRange))

const displayTiers = computed(() => (tierEditing.value ? tierDraft.value : partnershipConfig.tierList))

const commissionRangeLabel = computed(() => partnershipConfig.commissionRateRange)
const activeRechargeMin = computed(() => partnershipConfig.activeRechargeMin)
const activeBetMin = computed(() => partnershipConfig.activeBetMin)

const partnershipFinance = computed(() => team.value?.earnings?.finance || null)

const overviewCards = computed(() => {
  const e = team.value?.earnings
  const f = partnershipFinance.value
  return [
    { key: 'netProfit', label: '本月净盈利', value: fmt(f?.netProfit ?? e?.netProfit), gold: true },
    { key: 'est', label: '本月预估佣金', value: fmt(e?.totalCommissionEst ?? e?.tier1CommissionEst), gold: true },
    { key: 'active', label: '有效会员(月)', value: String(e?.activeMembers ?? 0) },
    { key: 'carry', label: '上月结余', value: fmt(f?.lastMonthBalance ?? e?.lastMonthBalance) },
  ]
})

const kpiCards = computed(() => {
  if (!team.value) return []
  const t = team.value
  return [
    { key: 'rebates', label: '已到账佣金', value: fmtNum(t.earnings?.rebatesTotal), unit: moneyUnit.value, gold: true },
    { key: 'est', label: '预估佣金', value: fmtNum(t.earnings?.totalCommissionEst), unit: moneyUnit.value, gold: true },
    { key: 'count', label: '团队人数', value: String(t.summary?.count ?? 0), unit: '人' },
    { key: 'recharge', label: '团队充值', value: fmtNum(t.summary?.totalRecharge), unit: moneyUnit.value },
    { key: 'bet', label: '团队投注', value: fmtNum(t.summary?.totalBet), unit: moneyUnit.value },
    { key: 'tier1', label: '一级下级(直属)', value: String(t.tier1?.count ?? 0), unit: '人' },
    { key: 'tier23', label: '二/三级', value: String((t.tier2?.count || 0) + (t.tier3?.count || 0)), unit: '人' },
    { key: 'balance', label: '团队余额', value: fmtNum(t.summary?.totalBalance), unit: moneyUnit.value },
  ]
})

const financeRows = computed(() => {
  const f = partnershipFinance.value
  if (!f) return []
  return [
    [
      { label: '存款金额', value: fmt(f.depositAmount) },
      { label: '投注流水', value: fmt(f.betTurnover) },
      { label: '总输赢', value: fmt(f.totalWinLoss) },
    ],
    [
      { label: '优惠活动', value: fmt(f.promoAmount) },
      { label: '返水金额', value: fmt(f.rebateAmount) },
      { label: '平台费', value: fmt(f.platformFee) },
    ],
    [
      { label: '资金费', value: fmt(f.fundFee) },
      { label: '扶持红利', value: fmt(f.supportBonus) },
      { label: '提成金额', value: fmt(f.commissionAmount ?? team.value?.earnings?.totalCommissionEst) },
    ],
  ]
})

function memberActive(m) {
  return isActiveMember(m, {
    activeRechargeMin: activeRechargeMin.value,
    activeBetMin: activeBetMin.value,
  })
}

const rootInitial = computed(() => {
  const name = team.value?.root?.username || '?'
  return name.slice(0, 1).toUpperCase()
})

const selectedAgent = computed(() => {
  if (!selectedUserId.value) return null
  return searchResults.value.find((u) => String(u.id) === selectedUserId.value) || null
})

function userInitial(name) {
  return (name || '?').slice(0, 1).toUpperCase()
}

function depositMethodText(order) {
  if (order.payMethod === 'cny_qrcode') {
    return order.cnyChannel === 'alipay' ? '支付宝' : '微信'
  }
  return depositMethodLabel[order.payMethod] || `${order.payCurrency || ''} ${order.payNetwork || ''}`.trim()
}

async function loadTeamDeposits(userId) {
  if (!userId) {
    teamDeposits.value = []
    return
  }
  teamDepositsLoading.value = true
  try {
    const res = await adminApi.team.deposits({ userId })
    teamDeposits.value = res.data || []
  } catch {
    teamDeposits.value = []
  } finally {
    teamDepositsLoading.value = false
  }
}

async function loadTeam(userId) {
  loading.value = true
  msg.value = ''
  try {
    await ensureRate()
    const res = await adminApi.team.get(userId ? { userId } : undefined)
    team.value = res.data
    if (res.data?.partnershipConfig) {
      partnershipConfig.applyConfig(res.data.partnershipConfig)
    }
  } catch (e) {
    team.value = null
    msg.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function searchUsers(opts = {}) {
  if (!isAdmin.value) return
  const page = Math.max(1, Number(opts.page ?? agentPage.value) || 1)
  const pageSize = Math.min(50, Math.max(10, Number(opts.pageSize ?? agentPageSize.value) || 20))
  agentPage.value = page
  agentPageSize.value = pageSize
  const seq = ++agentSearchSeq
  agentsLoading.value = true
  try {
    const res = await adminApi.team.search(searchQ.value.trim(), {
      page,
      pageSize,
    })
    if (seq !== agentSearchSeq) return
    const payload = res?.data && Array.isArray(res.data.items) ? res.data : res
    const items = Array.isArray(payload?.items) ? payload.items : []
    searchResults.value = items
    agentTotal.value = Number(payload?.total) || items.length
    const serverPage = Number(payload?.page)
    if (serverPage > 0) agentPage.value = serverPage
    const serverSize = Number(payload?.pageSize)
    if (serverSize > 0) agentPageSize.value = serverSize
  } finally {
    if (seq === agentSearchSeq) agentsLoading.value = false
  }
}

function resetAgentSearch() {
  return searchUsers({ page: 1 })
}

function onAgentPageChange(page) {
  searchUsers({ page })
}

function onAgentPageSizeChange(pageSize) {
  searchUsers({ page: 1, pageSize })
}

async function pickUser(id) {
  selectedUserId.value = String(id)
  await Promise.all([
    loadTeam(id),
    loadTeamDeposits(id),
    isAdmin.value ? previewSettlement(false) : Promise.resolve(),
  ])
}

async function loadTierSettings() {
  try {
    const res = await adminApi.team.settings.get()
    partnershipConfig.applyConfig(res.data)
  } catch {
    partnershipConfig.applyConfig({ tiers: DEFAULT_TIERS })
  }
}

function startTierEdit() {
  tierDraft.value = JSON.parse(JSON.stringify(partnershipConfig.tierList))
  tierEditing.value = true
  rulesOpen.value = true
  tierMsg.value = ''
}

function cancelTierEdit() {
  tierEditing.value = false
  tierMsg.value = ''
}

function addTierRow() {
  const rows = tierDraft.value
  const last = rows[rows.length - 1]
  tierDraft.value = [
    ...rows,
    {
      profitMin: last ? Number(last.profitMax ?? last.profitMin) + 1 : 1,
      profitMax: null,
      members: last?.members ?? 5,
      rate: last ? Math.min(100, Number(last.rate) + 5) : 35,
    },
  ]
}

function removeTierRow(index) {
  if (tierDraft.value.length <= 1) return
  tierDraft.value = tierDraft.value.filter((_, i) => i !== index)
}

async function saveTierSettings() {
  tierSaving.value = true
  tierMsg.value = ''
  try {
    const payload = tierDraft.value.map((t, i) => ({
      profitMin: Number(t.profitMin) || 0,
      profitMax: i === tierDraft.value.length - 1 ? null : (t.profitMax === '' || t.profitMax == null ? null : Number(t.profitMax)),
      members: Number(t.members) || 1,
      rate: Number(t.rate) || 0,
    }))
    const res = await adminApi.team.settings.save({ tiers: payload })
    partnershipConfig.applyConfig(res.data)
    tierEditing.value = false
    tierMsg.value = '档位已保存，前台与结算将使用新配置'
    await loadTeam(selectedUserId.value || undefined)
  } catch (e) {
    tierMsg.value = e.message || '保存失败'
  } finally {
    tierSaving.value = false
  }
}

async function resetTierDefaults() {
  if (!window.confirm('确定恢复为系统默认档位？')) return
  tierSaving.value = true
  tierMsg.value = ''
  try {
    const res = await adminApi.team.settings.reset()
    partnershipConfig.applyConfig(res.data)
    tierEditing.value = false
    tierMsg.value = '已恢复默认档位'
    await loadTeam(selectedUserId.value || undefined)
  } catch (e) {
    tierMsg.value = e.message || '重置失败'
  } finally {
    tierSaving.value = false
  }
}

async function refresh() {
  await loadTierSettings()
  if (isAdmin.value) await searchUsers()
  await loadTeam(selectedUserId.value || undefined)
  await loadTeamDeposits(selectedUserId.value || undefined)
  if (isAdmin.value && selectedUserId.value) {
    await previewSettlement(false)
  }
}

async function previewSettlement(showLoading = true) {
  if (!isAdmin.value || !selectedUserId.value) return
  if (showLoading) settleLoading.value = true
  settleMsg.value = ''
  try {
    const res = await adminApi.team.settlements.preview({
      userId: selectedUserId.value,
      month: settleMonth.value,
    })
    settlePreview.value = res.data
  } catch (e) {
    settlePreview.value = null
    settleMsg.value = e.message || '预览失败'
    settleMsgOk.value = false
  } finally {
    if (showLoading) settleLoading.value = false
  }
}

async function payCurrentAgent() {
  if (!selectedUserId.value) return
  if (!window.confirm(`确认向当前代理发放 ${settleMonth.value} 月合营佣金？`)) return
  settlePaying.value = true
  settleMsg.value = ''
  try {
    const res = await adminApi.team.settlements.pay({
      userId: Number(selectedUserId.value),
      month: settleMonth.value,
    })
    settleMsg.value = res.data?.message || '发放完成'
    settleMsgOk.value = !!res.data?.ok
    await Promise.all([loadTeam(selectedUserId.value), previewSettlement(false)])
  } catch (e) {
    settleMsg.value = e.message || '发放失败'
    settleMsgOk.value = false
  } finally {
    settlePaying.value = false
  }
}

async function payAllAgents() {
  if (!window.confirm(`确认批量发放 ${settleMonth.value} 月所有代理合营佣金？已发放过的会自动跳过。`)) return
  settlePayingAll.value = true
  settleMsg.value = ''
  try {
    const res = await adminApi.team.settlements.payAll({ month: settleMonth.value })
    const s = res.data?.summary
    settleMsg.value = s
      ? `${settleMonth.value} 批量完成：成功发放 ${s.paid} 人，无需发放 ${s.skipped} 人，已发过 ${s.alreadyPaid} 人，失败 ${s.failed} 人`
      : '批量发放完成'
    settleMsgOk.value = true
    if (selectedUserId.value) {
      await Promise.all([loadTeam(selectedUserId.value), previewSettlement(false)])
    }
  } catch (e) {
    settleMsg.value = e.message || '批量发放失败'
    settleMsgOk.value = false
  } finally {
    settlePayingAll.value = false
  }
}

onMounted(async () => {
  await loadTierSettings()
  if (isAdmin.value) {
    await searchUsers()
    if (searchResults.value.length && !selectedUserId.value) {
      await pickUser(searchResults.value[0].id)
    }
    return
  }
  const roots = boundRootIds.value
  if (roots.length) {
    selectedUserId.value = String(roots[0])
  }
  await loadTeam(selectedUserId.value || undefined)
  await loadTeamDeposits(selectedUserId.value || undefined)
})
</script>

<template>
  <div class="admin-page admin-team">
    <header class="admin-team__page-head">
      <div>
        <h2 class="admin-page__title admin-team__title">
          代理中心
          <span v-if="team && !loading" class="admin-page__badge">{{ commissionPct }}</span>
        </h2>
        <p class="admin-team__hint">
          阶梯佣金 {{ commissionRangeLabel }} · 有效会员：月充 &gt; {{ activeRechargeMin }} 或月投 &gt; {{ activeBetMin }}
        </p>
      </div>
    </header>

    <div v-if="!isAdmin && boundRootIds.length > 1" class="admin-team__picker card">
      <div class="admin-team__picker-head">
        <div>
          <h3>切换一级代理</h3>
          <p>当前账号绑定了 {{ boundRootIds.length }} 条代理线，请选择要查看的团队</p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" :disabled="loading" @click="refresh">
          刷新
        </button>
      </div>
      <div class="admin-team__bound-list">
        <button
          v-for="id in boundRootIds"
          :key="id"
          type="button"
          class="admin-team__bound-btn"
          :class="{ 'admin-team__bound-btn--active': String(id) === selectedUserId }"
          @click="pickUser(id)"
        >
          ID {{ id }}
          <span v-if="String(id) === selectedUserId && team?.root?.username"> · {{ team.root.username }}</span>
        </button>
      </div>
    </div>

    <div v-if="isAdmin" class="admin-team__picker card">
      <div class="admin-team__picker-head">
        <div>
          <h3>选择代理</h3>
          <p>搜索后用分页查看，选中一名用户即可加载代理数据</p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" :disabled="loading" @click="refresh">
          刷新
        </button>
      </div>

      <div class="admin-team__search">
        <input
          v-model="searchQ"
          type="search"
          placeholder="用户名 / 邀请码 / ID"
          @keyup.enter="resetAgentSearch"
        />
        <button type="button" class="btn btn--primary btn--sm" @click="resetAgentSearch">搜索</button>
      </div>

      <div
        v-if="searchResults.length"
        :key="`agents-${agentPage}-${agentPageSize}`"
        class="admin-team__agent-list"
      >
        <button
          v-for="u in searchResults"
          :key="u.id"
          type="button"
          class="admin-team__agent-row"
          :class="{ 'admin-team__agent-row--active': String(u.id) === selectedUserId }"
          @click="pickUser(u.id)"
        >
          <span class="admin-team__chip-avatar">{{ userInitial(u.username) }}</span>
          <span class="admin-team__agent-main">
            <strong>{{ u.username }}</strong>
            <small>ID {{ u.id }} · {{ u.inviteCode }}</small>
          </span>
          <span class="admin-team__agent-recharge">{{ fmt(u.totalRecharge) }}</span>
        </button>
      </div>
      <div v-if="searchResults.length || agentsLoading" class="admin-team__agent-pager">
        <ElPagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="agentTotal"
          :current-page="agentPage"
          :page-size="agentPageSize"
          :page-sizes="[10, 20, 50]"
          :pager-count="7"
          @current-change="onAgentPageChange"
          @size-change="onAgentPageSizeChange"
        />
      </div>
      <div v-else-if="!agentsLoading && !loading" class="admin-team__picker-empty">
        <span class="admin-team__picker-icon" aria-hidden="true">🔍</span>
        <p>搜索并选择一名前台用户查看代理数据</p>
      </div>
    </div>

    <div v-if="isAdmin" class="card admin-team__settle">
      <div class="admin-team__settle-head">
        <div>
          <h3>月结佣金发放</h3>
          <p>每月 <strong>10 号</strong>（上海时间）系统会自动发放上月佣金；也可在此手动提前或补发。同月不可重复发放。</p>
        </div>
      </div>
      <div class="admin-team__settle-row">
        <label class="admin-team__settle-field">
          <span>结算月份</span>
          <input v-model="settleMonth" type="month" @change="previewSettlement()" />
        </label>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :disabled="!selectedUserId || settleLoading"
          @click="previewSettlement()"
        >
          {{ settleLoading ? '计算中…' : '预览结算' }}
        </button>
        <button
          type="button"
          class="btn btn--primary btn--sm"
          :disabled="!selectedUserId || settlePaying || settlePreview?.record?.paid"
          @click="payCurrentAgent"
        >
          {{ settlePaying ? '发放中…' : '发放当前代理' }}
        </button>
        <button
          type="button"
          class="btn btn--primary btn--sm admin-team__settle-all"
          :disabled="settlePayingAll"
          @click="payAllAgents"
        >
          {{ settlePayingAll ? '批量发放中…' : '批量发放全部' }}
        </button>
      </div>
      <p
        v-if="settleMsg"
        class="admin-page__msg"
        :class="settleMsgOk ? 'admin-team__msg--ok' : 'admin-team__msg--error'"
      >
        {{ settleMsg }}
      </p>
      <div v-if="settlePreview?.preview" class="admin-team__settle-preview">
        <div class="admin-team__settle-stat">
          <span>净盈利</span>
          <strong>{{ fmt(settlePreview.preview.finance?.netProfit) }}</strong>
        </div>
        <div class="admin-team__settle-stat">
          <span>有效会员</span>
          <strong>{{ settlePreview.preview.finance?.activeMembers ?? 0 }}</strong>
        </div>
        <div class="admin-team__settle-stat">
          <span>佣金比例</span>
          <strong>{{ settlePreview.preview.tier?.rate ?? 0 }}%</strong>
        </div>
        <div class="admin-team__settle-stat admin-team__settle-stat--gold">
          <span>应发佣金</span>
          <strong>{{ fmt(settlePreview.preview.payout?.commission) }}</strong>
        </div>
        <div class="admin-team__settle-stat">
          <span>状态</span>
          <strong :class="{ 'admin-team__settle-paid': settlePreview.record?.paid }">
            {{ settlePreview.record?.paid ? `已发放 ${settlePreview.record?.paid_at || ''}` : '待发放' }}
          </strong>
        </div>
      </div>
      <p v-else-if="selectedUserId && !settleLoading" class="admin-team__settle-hint">
        选择代理并点击「预览结算」查看 {{ settleMonth }} 月应发金额
      </p>
    </div>

    <div v-else class="admin-team__toolbar-row">
      <button type="button" class="btn btn--ghost btn--sm" :disabled="loading" @click="refresh">
        刷新数据
      </button>
    </div>

    <p v-if="msg" class="admin-page__msg admin-team__msg--error">{{ msg }}</p>

    <div v-if="loading" class="admin-team__loading card">
      <div class="admin-team__spinner" />
      <span>正在加载团队数据…</span>
    </div>

    <template v-else-if="team">
      <section class="admin-team__hero card">
        <div class="admin-team__hero-top">
          <div class="admin-team__hero-main">
            <div class="admin-team__avatar">{{ rootInitial }}</div>
            <div class="admin-team__hero-info">
              <h3>{{ team.root?.username || '—' }}</h3>
              <div class="admin-team__hero-meta">
                <span class="admin-team__pill">ID {{ team.root?.userId || '—' }}</span>
                <span class="admin-team__pill admin-team__pill--code">{{ team.root?.inviteCode || '—' }}</span>
                <span class="admin-team__pill">注册 {{ team.root?.memberSince || '—' }}</span>
              </div>
            </div>
          </div>
          <div v-if="team.earnings?.periodMonth" class="admin-team__period">
            <span>结算月</span>
            <strong>{{ team.earnings.periodMonth }}</strong>
          </div>
        </div>
        <div class="admin-team__hero-balances">
          <div class="admin-team__balance-item">
            <span>主钱包</span>
            <strong>{{ fmtNum(team.root?.balance) }}</strong>
            <small>元</small>
          </div>
          <div class="admin-team__balance-item">
            <span>游戏钱包</span>
            <strong>{{ fmtNum(team.root?.gameBalance) }}</strong>
            <small>元</small>
          </div>
          <div class="admin-team__balance-item">
            <span>累计充值</span>
            <strong>{{ fmtNum(team.root?.totalRecharge) }}</strong>
            <small>元</small>
          </div>
          <div class="admin-team__balance-item">
            <span>累计投注</span>
            <strong>{{ fmtNum(team.root?.totalBet) }}</strong>
            <small>元</small>
          </div>
        </div>
      </section>

      <div class="admin-team__kpi-grid">
        <div
          v-for="item in kpiCards"
          :key="item.key"
          class="admin-team__kpi card"
          :class="{ 'admin-team__kpi--gold': item.gold }"
        >
          <span class="admin-team__kpi-label">{{ item.label }}</span>
          <p class="admin-team__kpi-value">
            {{ item.value }}
            <small v-if="item.unit">{{ item.unit }}</small>
          </p>
        </div>
      </div>

      <div class="admin-team__dashboard">
        <section class="card admin-team__panel">
          <header class="admin-team__panel-head">
            <h3><span class="admin-team__bar" />本月合营概览</h3>
            <span class="admin-team__tier-tag">档位 {{ commissionPct }}</span>
          </header>
          <div class="admin-team__overview-grid">
            <div
              v-for="item in overviewCards"
              :key="item.key"
              class="admin-team__overview-item"
              :class="{ 'admin-team__overview-item--gold': item.gold }"
            >
              <span>{{ item.label }}</span>
              <strong>{{ item.value }}</strong>
            </div>
          </div>
          <button
            v-if="financeRows.length"
            type="button"
            class="admin-team__fold"
            @click="financeOpen = !financeOpen"
          >
            {{ financeOpen ? '收起财务报表' : '展开财务报表' }}
          </button>
          <div v-show="financeOpen && financeRows.length" class="admin-team__finance">
            <div v-for="(row, idx) in financeRows" :key="idx" class="admin-team__finance-row">
              <div v-for="cell in row" :key="cell.label" class="admin-team__finance-cell">
                <span>{{ cell.label }}</span>
                <strong>{{ cell.value }}</strong>
              </div>
            </div>
          </div>
        </section>

        <section class="card admin-team__panel admin-team__panel--rules">
          <button type="button" class="admin-team__panel-head admin-team__panel-head--btn" @click="rulesOpen = !rulesOpen">
            <h3><span class="admin-team__bar" />佣金档位表</h3>
            <span class="admin-team__fold-icon" :class="{ 'admin-team__fold-icon--open': rulesOpen }">›</span>
          </button>
          <div v-show="rulesOpen" class="admin-team__rules-body">
            <div v-if="isAdmin" class="admin-team__rules-toolbar">
              <template v-if="!tierEditing">
                <button type="button" class="btn btn--ghost btn--sm" @click="startTierEdit">编辑档位</button>
              </template>
              <template v-else>
                <button type="button" class="btn btn--primary btn--sm" :disabled="tierSaving" @click="saveTierSettings">
                  保存
                </button>
                <button type="button" class="btn btn--ghost btn--sm" :disabled="tierSaving" @click="cancelTierEdit">
                  取消
                </button>
                <button type="button" class="btn btn--ghost btn--sm" :disabled="tierSaving" @click="addTierRow">
                  新增一档
                </button>
                <button type="button" class="btn btn--ghost btn--sm" :disabled="tierSaving" @click="resetTierDefaults">
                  恢复默认
                </button>
              </template>
            </div>
            <p v-if="tierMsg" class="admin-team__tier-msg">{{ tierMsg }}</p>
            <div class="admin-page__table-wrap">
              <table class="admin-team__table admin-team__table--compact">
                <thead>
                  <tr>
                    <template v-if="tierEditing">
                      <th>净盈利下限</th>
                      <th>净盈利上限</th>
                      <th>有效会员</th>
                      <th>比例 %</th>
                      <th />
                    </template>
                    <template v-else>
                      <th>净盈利</th>
                      <th>有效会员</th>
                      <th>比例</th>
                    </template>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(tier, index) in displayTiers" :key="index">
                    <template v-if="tierEditing">
                      <td><input v-model.number="tier.profitMin" type="number" min="0" class="admin-team__tier-input" /></td>
                      <td>
                        <input
                          v-if="index < displayTiers.length - 1"
                          v-model.number="tier.profitMax"
                          type="number"
                          min="0"
                          class="admin-team__tier-input"
                        />
                        <span v-else class="admin-team__tier-unlimited">以上</span>
                      </td>
                      <td><input v-model.number="tier.members" type="number" min="1" class="admin-team__tier-input admin-team__tier-input--sm" /></td>
                      <td><input v-model.number="tier.rate" type="number" min="0" max="100" class="admin-team__tier-input admin-team__tier-input--sm" /></td>
                      <td>
                        <button
                          v-if="displayTiers.length > 1"
                          type="button"
                          class="admin-team__tier-del"
                          @click="removeTierRow(index)"
                        >
                          删
                        </button>
                      </td>
                    </template>
                    <template v-else>
                      <td>
                        {{ tier.profitMax != null ? `${tier.profitMin.toLocaleString()} - ${tier.profitMax.toLocaleString()}` : `${tier.profitMin.toLocaleString()} 以上` }}
                      </td>
                      <td>{{ tier.members }} 人</td>
                      <td class="text-gold">{{ tier.rate }}%</td>
                    </template>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="admin-team__rules-note">
              本月佣金 = (净盈利 + 上月结余) × 档位；有效会员 &lt; 5 不发放；负盈利结转；次月 7-15 日发放。保存后立即影响结算与前台展示。
            </p>
          </div>
        </section>
      </div>

      <section v-if="team.earnings?.rebates?.length" class="card admin-team__section">
        <header class="admin-team__section-head">
          <h3>佣金明细</h3>
          <span class="admin-team__count">{{ team.earnings.rebates.length }} 条记录</span>
        </header>
        <div class="admin-page__table-wrap">
          <table class="admin-team__table">
            <thead>
              <tr>
                <th>时间</th>
                <th>金额</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in team.earnings.rebates" :key="r.id">
                <td>{{ r.createdAt }}</td>
                <td><span class="admin-team__money">+{{ fmt(r.money) }}</span></td>
                <td class="admin-team__memo">{{ r.memo }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card admin-team__section">
        <header class="admin-team__section-head">
          <h3>团队充值记录</h3>
          <span class="admin-team__count">{{ teamDeposits.length }} 条</span>
        </header>
        <div class="admin-page__table-wrap">
          <table class="admin-team__table">
            <thead>
              <tr>
                <th>用户</th>
                <th>到账</th>
                <th>应付</th>
                <th>方式</th>
                <th>状态</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="teamDepositsLoading">
                <td colspan="6">加载充值记录…</td>
              </tr>
              <tr v-else-if="!teamDeposits.length">
                <td colspan="6">该代理线暂无充值记录</td>
              </tr>
              <tr v-for="order in teamDeposits" :key="order.id">
                <td>{{ order.username || `#${order.userId}` }}</td>
                <td>{{ fmt(order.amountBrl) }}</td>
                <td>{{ order.payAmount }} {{ order.payCurrency }}</td>
                <td>{{ depositMethodText(order) }}</td>
                <td>
                  <span class="adm-status" :class="`adm-status--${order.status}`">
                    {{ depositStatusLabel[order.status] || order.status }}
                  </span>
                </td>
                <td>{{ formatAdminTime(order.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div v-if="!visibleTiers.length" class="card admin-team__empty">
        <span class="admin-team__empty-icon" aria-hidden="true">👥</span>
        <h4>暂无下级成员</h4>
        <p>分享邀请码 <code>{{ team.root?.inviteCode }}</code> 发展团队</p>
      </div>

      <section
        v-for="tier in visibleTiers"
        :key="tier.key"
        class="card admin-team__section admin-team__tier"
        :class="`admin-team__tier--${tier.accent}`"
      >
        <header class="admin-team__section-head">
          <div>
            <h3>{{ tier.label }}</h3>
            <span class="admin-team__tier-tag">{{ tier.rate }}</span>
          </div>
          <div class="admin-team__tier-kpis">
            <span><em>{{ team[tier.key].count }}</em> 人</span>
            <span>充值 <em>{{ fmt(team[tier.key].totalRecharge) }}</em></span>
            <span>投注 <em>{{ fmt(team[tier.key].totalBet) }}</em></span>
          </div>
        </header>
        <div class="admin-page__table-wrap">
          <table class="admin-team__table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>层级</th>
                <th>注册日</th>
                <th>累计充值</th>
                <th>累计投注</th>
                <th>本月充值</th>
                <th>本月投注</th>
                <th>余额</th>
                <th>有效会员</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in team[tier.key].members || []" :key="m.userId || m.username">
                <td>
                  <div class="admin-team__member">
                    <span class="admin-team__member-avatar">{{ userInitial(m.username) }}</span>
                    <strong>{{ m.username }}</strong>
                  </div>
                </td>
                <td><span class="admin-team__level">{{ m.tier }} 级</span></td>
                <td>{{ m.createdAt }}</td>
                <td>{{ fmt(m.totalRecharge) }}</td>
                <td>{{ fmt(m.totalBet) }}</td>
                <td>{{ fmt(m.monthRecharge) }}</td>
                <td>{{ fmt(m.monthBet) }}</td>
                <td>{{ fmt(m.balance) }}</td>
                <td>
                  <span
                    class="admin-team__valid"
                    :class="{ 'admin-team__valid--yes': memberActive(m) }"
                  >
                    {{ memberActive(m) ? '是' : '否' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <div v-else-if="isAdmin && selectedAgent && !loading" class="card admin-team__empty">
      <span class="admin-team__empty-icon" aria-hidden="true">📊</span>
      <h4>暂无团队数据</h4>
      <p>用户 {{ selectedAgent.username }} 尚未产生代理统计</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-team {
  max-width: 1200px;

  &__page-head {
    margin-bottom: 18px;
  }

  &__title {
    margin-bottom: 6px !important;
  }

  &__hint {
    margin: 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--adm-text-3);
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--adm-gold-dim);
    border: 1px solid rgba(212, 160, 23, 0.18);
    display: inline-block;
  }

  &__toolbar-row {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 4px;
  }

  &__picker {
    margin-bottom: 16px;
    padding: 16px 18px !important;
  }

  &__settle {
    margin-bottom: 16px;
    padding: 16px 18px !important;
    border: 1px solid rgba(212, 160, 23, 0.22);
    background: linear-gradient(180deg, rgba(212, 160, 23, 0.06), transparent);
  }

  &__settle-head {
    margin-bottom: 12px;

    h3 {
      margin: 0 0 4px;
      font-size: 15px;
    }

    p {
      margin: 0;
      font-size: 12px;
      color: var(--adm-text-3);
      line-height: 1.5;
    }
  }

  &__settle-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: flex-end;
  }

  &__settle-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--adm-text-3);

    input {
      min-width: 150px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--adm-border);
      background: var(--adm-bg-2);
      color: var(--adm-text);
    }
  }

  &__settle-preview {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--adm-border);
  }

  &__settle-stat {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--adm-bg-2);
    border: 1px solid var(--adm-border);

    span {
      font-size: 11px;
      color: var(--adm-text-3);
    }

    strong {
      font-size: 15px;
      color: var(--adm-text);
    }

    &--gold strong {
      color: var(--adm-gold);
    }
  }

  &__settle-paid {
    color: #3d9a68 !important;
    font-size: 13px !important;
  }

  &__settle-hint {
    margin: 12px 0 0;
    font-size: 12px;
    color: var(--adm-text-3);
  }

  &__settle-all {
    background: linear-gradient(135deg, #c9920f, #e8bc3a);
    border-color: transparent;
    color: #1a1408;
  }

  &__msg--ok {
    color: #3d9a68 !important;
  }

  &__picker-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;

    h3 {
      font-size: 14px;
      font-weight: 650;
      color: var(--adm-text);
      margin: 0 0 2px;
    }

    p {
      margin: 0;
      font-size: 12px;
      color: var(--adm-text-3);
    }
  }

  &__search {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;

    input[type='search'] {
      flex: 1;
      min-width: 0;
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid var(--adm-card-border);
      background: var(--adm-input-bg);
      color: var(--adm-text);
      font-size: 13px;

      &:focus {
        outline: none;
        border-color: rgba(212, 160, 23, 0.45);
        box-shadow: 0 0 0 3px var(--adm-gold-dim);
      }
    }
  }

  &__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__agent-list {
    overflow: visible;
    border: 1px solid var(--adm-card-border);
    border-radius: 10px;
    background: var(--adm-bg-2, rgba(255, 255, 255, 0.02));
  }

  &__agent-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--adm-card-border);
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;

    &:last-child {
      border-bottom: 0;
    }

    &:hover {
      background: rgba(212, 160, 23, 0.08);
    }

    &--active {
      background: var(--adm-gold-dim);
    }
  }

  &__agent-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;

    strong {
      font-size: 13px;
    }

    small {
      font-size: 11px;
      color: var(--adm-text-3);
    }
  }

  &__agent-recharge {
    font-size: 12px;
    color: var(--adm-gold);
    font-weight: 600;
    flex-shrink: 0;
  }

  &__agent-count {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--adm-text-3);
  }

  &__agent-pager {
    position: relative;
    z-index: 2;
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    margin-top: 10px;
    pointer-events: auto;
  }

  &__bound-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__bound-btn {
    padding: 7px 14px;
    border-radius: 999px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg);
    color: var(--adm-text-2);
    font-size: 13px;
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s;

    &--active {
      border-color: rgba(212, 160, 23, 0.45);
      background: var(--adm-gold-dim);
      color: var(--adm-nav-active-text, var(--adm-gold));
      font-weight: 600;
    }
  }

  &__chip {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px 7px 7px;
    border-radius: 12px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg);
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s, transform 0.15s;
    text-align: left;

    &:hover {
      border-color: rgba(212, 160, 23, 0.35);
      transform: translateY(-1px);
    }

    &.active {
      border-color: rgba(212, 160, 23, 0.5);
      background: var(--adm-gold-dim);
      box-shadow: 0 0 0 1px rgba(212, 160, 23, 0.12);
    }

    strong {
      display: block;
      font-size: 13px;
      color: var(--adm-text);
    }

    small {
      display: block;
      font-size: 11px;
      color: var(--adm-text-3);
      margin-top: 1px;
    }
  }

  &__chip-avatar {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 700;
    color: #1a1408;
    background: linear-gradient(135deg, #e0b83a, #c4920a);
    flex-shrink: 0;
  }

  &__picker-empty {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 10px;
    background: var(--adm-perm-bg);
    border: 1px dashed var(--adm-card-border);

    p {
      margin: 0;
      font-size: 13px;
      color: var(--adm-text-3);
    }
  }

  &__picker-icon {
    font-size: 16px;
    opacity: 0.6;
  }

  &__msg--error {
    color: var(--adm-danger) !important;
    background: rgba(240, 113, 120, 0.1) !important;
    border-color: rgba(240, 113, 120, 0.25) !important;
  }

  &__loading {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 36px !important;
    color: var(--adm-text-3);
    font-size: 14px;
  }

  &__spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--adm-gold-dim);
    border-top-color: var(--adm-gold);
    border-radius: 50%;
    animation: team-spin 0.7s linear infinite;
  }

  /* ── Hero ── */
  &__hero {
    margin-bottom: 14px;
    padding: 0 !important;
    overflow: hidden;
    border-color: rgba(212, 160, 23, 0.22) !important;
    background: linear-gradient(135deg, var(--adm-gold-dim) 0%, var(--adm-card) 55%) !important;
  }

  &__hero-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 20px 14px;
    border-bottom: 1px solid var(--adm-card-border);
  }

  &__hero-main {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }

  &__avatar {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    display: grid;
    place-items: center;
    font-size: 20px;
    font-weight: 800;
    color: #1a1408;
    background: linear-gradient(145deg, #f0c14b, #b8860b);
    box-shadow: 0 6px 18px rgba(184, 134, 11, 0.28);
    flex-shrink: 0;
  }

  &__hero-info h3 {
    margin: 0 0 6px;
    font-size: 18px;
    font-weight: 700;
    color: var(--adm-text);
  }

  &__hero-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__pill {
    display: inline-flex;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    color: var(--adm-text-2);
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);

    &--code {
      font-family: 'SF Mono', Consolas, monospace;
      color: var(--adm-nav-active-text, var(--adm-gold));
      border-color: rgba(212, 160, 23, 0.28);
      background: var(--adm-gold-dim);
    }
  }

  &__period {
    text-align: right;
    flex-shrink: 0;

    span {
      display: block;
      font-size: 11px;
      color: var(--adm-text-3);
      margin-bottom: 2px;
    }

    strong {
      font-size: 15px;
      font-weight: 700;
      color: var(--adm-text);
    }
  }

  &__hero-balances {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0;
  }

  &__balance-item {
    padding: 14px 18px;
    border-right: 1px solid var(--adm-card-border);

    &:last-child {
      border-right: none;
    }

    span {
      display: block;
      font-size: 11px;
      color: var(--adm-text-3);
      margin-bottom: 4px;
    }

    strong {
      display: block;
      font-size: 17px;
      font-weight: 700;
      color: var(--adm-text);
      line-height: 1.2;
    }

    small {
      font-size: 10px;
      color: var(--adm-text-3);
      margin-left: 2px;
    }
  }

  /* ── KPI strip ── */
  &__kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 14px;
  }

  &__kpi {
    padding: 12px 14px !important;
    transition: transform 0.15s;

    &:hover {
      transform: translateY(-1px);
    }

    &--gold {
      border-color: rgba(212, 160, 23, 0.28) !important;
      background: linear-gradient(180deg, var(--adm-gold-dim), var(--adm-card)) !important;
    }
  }

  &__kpi-label {
    display: block;
    font-size: 11px;
    color: var(--adm-text-3);
    margin-bottom: 4px;
  }

  &__kpi-value {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: var(--adm-text);
    line-height: 1.2;

    small {
      font-size: 11px;
      font-weight: 500;
      color: var(--adm-text-3);
      margin-left: 3px;
    }
  }

  &__kpi--gold &__kpi-value {
    color: var(--adm-nav-active-text, var(--adm-gold));
  }

  /* ── Dashboard panels ── */
  &__dashboard {
    display: grid;
    grid-template-columns: 1.4fr 1fr;
    gap: 12px;
    margin-bottom: 16px;
    align-items: start;
  }

  &__panel {
    padding: 0 !important;
    overflow: hidden;
  }

  &__panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--adm-card-border);

    h3 {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 650;
      margin: 0;
      color: var(--adm-text);
    }

    &--btn {
      width: 100%;
      border: none;
      background: none;
      cursor: pointer;
      text-align: left;
      transition: background 0.15s;

      &:hover {
        background: var(--adm-card-hover);
      }
    }
  }

  &__bar {
    display: inline-block;
    width: 3px;
    height: 14px;
    border-radius: 2px;
    background: linear-gradient(180deg, #e0b83a, #b8860b);
    flex-shrink: 0;
  }

  &__tier-tag {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--adm-gold-dim);
    color: var(--adm-nav-active-text, var(--adm-gold));
    border: 1px solid rgba(212, 160, 23, 0.22);
    white-space: nowrap;
  }

  &__fold {
    display: block;
    width: calc(100% - 36px);
    margin: 0 18px 12px;
    padding: 7px;
    border: 1px dashed var(--adm-card-border);
    border-radius: 8px;
    background: transparent;
    color: var(--adm-text-3);
    font-size: 12px;
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s;

    &:hover {
      color: var(--adm-text);
      border-color: rgba(212, 160, 23, 0.35);
    }
  }

  &__fold-icon {
    display: inline-block;
    font-size: 18px;
    color: var(--adm-text-3);
    transform: rotate(90deg);
    transition: transform 0.2s;

    &--open {
      transform: rotate(-90deg);
    }
  }

  &__overview-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    padding: 14px 18px;
  }

  &__overview-item {
    padding: 11px 13px;
    border-radius: 10px;
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);

    span {
      display: block;
      font-size: 11px;
      color: var(--adm-text-3);
      margin-bottom: 3px;
    }

    strong {
      font-size: 17px;
      font-weight: 700;
      color: var(--adm-text);
    }

    &--gold strong {
      color: var(--adm-nav-active-text, var(--adm-gold));
    }
  }

  &__finance {
    padding: 0 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__finance-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }

  &__finance-cell {
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);

    span {
      display: block;
      font-size: 10px;
      color: var(--adm-text-3);
      margin-bottom: 2px;
    }

    strong {
      font-size: 13px;
      font-weight: 600;
      color: var(--adm-text);
    }
  }

  &__rules-body {
    padding-bottom: 4px;
  }

  &__rules-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px 18px 0;
  }

  &__tier-msg {
    margin: 8px 18px 0;
    font-size: 12px;
    color: var(--adm-nav-active-text, var(--adm-gold));
  }

  &__tier-input {
    width: 100%;
    min-width: 72px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-input-bg);
    color: var(--adm-text);
    font-size: 12px;

    &--sm {
      min-width: 56px;
      max-width: 72px;
    }

    &:focus {
      outline: none;
      border-color: rgba(212, 160, 23, 0.45);
    }
  }

  &__tier-unlimited {
    font-size: 12px;
    color: var(--adm-text-3);
  }

  &__tier-del {
    border: none;
    background: rgba(240, 113, 120, 0.12);
    color: var(--adm-danger);
    font-size: 11px;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  &__rules-note {
    margin: 0;
    padding: 10px 18px 14px;
    font-size: 11px;
    line-height: 1.55;
    color: var(--adm-text-3);
    border-top: 1px solid var(--adm-card-border);
  }

  /* ── Tables & tiers ── */
  &__section {
    margin-bottom: 14px;
    padding: 0 !important;
    overflow: hidden;
  }

  &__section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--adm-card-border);

    h3 {
      font-size: 14px;
      font-weight: 650;
      margin: 0;
      color: var(--adm-text);
    }
  }

  &__count {
    font-size: 12px;
    color: var(--adm-text-3);
  }

  &__tier-kpis {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 12px;
    color: var(--adm-text-3);

    em {
      font-style: normal;
      font-weight: 600;
      color: var(--adm-text);
    }
  }

  &__table--compact th,
  &__table--compact td {
    padding: 9px 14px;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;

    th, td {
      padding: 11px 16px;
      text-align: left;
      border-bottom: 1px solid var(--adm-row-border);
      vertical-align: middle;
    }

    th {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--adm-text-3);
      background: var(--adm-table-head-bg);
    }

    tbody tr {
      transition: background 0.15s;

      &:hover {
        background: var(--adm-card-hover);
      }

      &:last-child td {
        border-bottom: none;
      }
    }
  }

  &__valid {
    display: inline-flex;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: var(--adm-text-3);
    background: var(--adm-perm-bg);

    &--yes {
      color: var(--adm-success);
      background: rgba(62, 207, 142, 0.12);
    }
  }

  &__tier--gold { border-left: 3px solid var(--adm-gold); }
  &__tier--blue { border-left: 3px solid var(--adm-info); }
  &__tier--purple { border-left: 3px solid #a78bfa; }

  &__money {
    font-weight: 600;
    color: var(--adm-nav-active-text, var(--adm-gold));
  }

  &__memo {
    color: var(--adm-text-2);
    max-width: 320px;
    white-space: normal;
  }

  &__member {
    display: flex;
    align-items: center;
    gap: 8px;

    strong { font-weight: 600; }
  }

  &__member-avatar {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: grid;
    place-items: center;
    font-size: 10px;
    font-weight: 700;
    color: #1a1408;
    background: linear-gradient(135deg, #e0b83a, #c4920a);
    flex-shrink: 0;
  }

  &__level {
    display: inline-flex;
    padding: 2px 7px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    background: var(--adm-perm-bg);
    color: var(--adm-text-2);
  }

  &__empty {
    text-align: center;
    padding: 40px 20px !important;
    margin-bottom: 14px;

    h4 {
      margin: 0 0 6px;
      font-size: 15px;
      color: var(--adm-text);
    }

    p {
      margin: 0;
      font-size: 13px;
      color: var(--adm-text-3);
    }

    code {
      font-family: 'SF Mono', Consolas, monospace;
      color: var(--adm-nav-active-text, var(--adm-gold));
      font-size: 13px;
    }
  }

  &__empty-icon {
    display: block;
    font-size: 28px;
    margin-bottom: 10px;
    opacity: 0.7;
  }

  .text-gold {
    color: var(--adm-nav-active-text, var(--adm-gold));
    font-weight: 600;
  }
}

.admin-page__table-wrap {
  overflow-x: auto;
}

@media (max-width: 960px) {
  .admin-team__dashboard {
    grid-template-columns: 1fr;
  }

  .admin-team__kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {
  .admin-team__hero-balances {
    grid-template-columns: repeat(2, 1fr);
  }

  .admin-team__balance-item {
    border-right: none;
    border-bottom: 1px solid var(--adm-card-border);

    &:nth-child(odd) {
      border-right: 1px solid var(--adm-card-border);
    }

    &:nth-last-child(-n + 2) {
      border-bottom: none;
    }
  }

  .admin-team__finance-row {
    grid-template-columns: 1fr 1fr;
  }

  .admin-team__overview-grid {
    grid-template-columns: 1fr;
  }
}

@keyframes team-spin {
  to { transform: rotate(360deg); }
}
</style>
