<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '@/api/admin'
import { formatAdminTime } from '@/utils/datetime'

const filterStatus = ref('pending')
const searchUser = ref('')
const orders = ref([])
const pendingCount = ref(0)
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const totalPages = ref(1)
const msg = ref('')
const loading = ref(false)
const txHashInput = ref('')
const confirmId = ref(null)
const userPanel = ref(null)

const statusLabel = {
  pending: '待确认',
  completed: '已完成',
  expired: '已过期',
  rejected: '已拒绝',
}

const payMethodLabel = {
  usdt: 'USDT',
  cny_qrcode: '扫码(CNY)',
  cny_merchant: '商户(CNY)',
}

function methodText(o) {
  if (o.payMethod === 'cny_qrcode') {
    return o.cnyChannel === 'alipay' ? '支付宝' : '微信'
  }
  return payMethodLabel[o.payMethod] || `${o.payCurrency} ${o.payNetwork || ''}`.trim()
}

async function load() {
  loading.value = true
  try {
    const res = await adminApi.deposits.list({
      status: filterStatus.value || undefined,
      username: searchUser.value.trim() || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    orders.value = res.data.items || []
    total.value = Number(res.data.total) || 0
    pendingCount.value = res.data.pendingCount || 0
    page.value = Number(res.data.page) || page.value
    pageSize.value = Number(res.data.pageSize) || pageSize.value
    totalPages.value = Number(res.data.totalPages) || 1
  } finally {
    loading.value = false
  }
}

function applyFilter(status) {
  filterStatus.value = status
  page.value = 1
  load()
}

function onSearch() {
  page.value = 1
  load()
}

function goPage(next) {
  const p = Math.min(totalPages.value, Math.max(1, Number(next) || 1))
  if (p === page.value) return
  page.value = p
  load()
}

function onPageSizeChange() {
  page.value = 1
  load()
}

const pageNumbers = computed(() => {
  const totalP = totalPages.value
  const cur = page.value
  if (totalP <= 7) return Array.from({ length: totalP }, (_, i) => i + 1)
  const set = new Set([1, totalP, cur - 1, cur, cur + 1])
  return [...set].filter((n) => n >= 1 && n <= totalP).sort((a, b) => a - b)
})

async function openUserHistory(userId) {
  const res = await adminApi.deposits.userHistory(userId)
  userPanel.value = res.data
}

function closeUserPanel() {
  userPanel.value = null
}

function startConfirm(id) {
  confirmId.value = id
  txHashInput.value = ''
}

function cancelConfirm() {
  confirmId.value = null
  txHashInput.value = ''
}

async function confirmOrder() {
  if (!confirmId.value) return
  try {
    await adminApi.deposits.confirm(confirmId.value, txHashInput.value.trim() || undefined)
    msg.value = '已确认到账，余额已入账'
    cancelConfirm()
    await load()
    if (userPanel.value) await openUserHistory(userPanel.value.user.id)
  } catch (e) {
    alert(e.message)
  }
}

async function rejectOrder(id) {
  const reason = prompt('拒绝原因（可选）', '未到账')
  if (reason === null) return
  try {
    await adminApi.deposits.reject(id, reason || '未到账')
    msg.value = '已拒绝到账，余额未入账'
    await load()
    if (userPanel.value) await openUserHistory(userPanel.value.user.id)
  } catch (e) {
    alert(e.message)
  }
}

function formatTime(v) {
  return formatAdminTime(v)
}

const emptyText = computed(() => (loading.value ? '加载中…' : '暂无记录'))

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <div class="admin-page__toolbar card">
      <div class="admin-page__filters">
        <span v-if="pendingCount" class="admin-page__badge">{{ pendingCount }} 待确认</span>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === 'pending' }"
          @click="applyFilter('pending')"
        >
          待确认
        </button>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === '' }"
          @click="applyFilter('')"
        >
          全部记录
        </button>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === 'completed' }"
          @click="applyFilter('completed')"
        >
          已完成
        </button>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === 'expired' }"
          @click="applyFilter('expired')"
        >
          已过期
        </button>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === 'rejected' }"
          @click="applyFilter('rejected')"
        >
          已拒绝
        </button>
      </div>
      <div class="admin-page__search">
        <input v-model="searchUser" placeholder="搜索用户名" @keyup.enter="onSearch" />
        <button type="button" class="btn btn--primary btn--sm" @click="onSearch">搜索</button>
      </div>
    </div>

    <p class="text-muted admin-page__summary">共 {{ total }} 条记录 · 第 {{ page }} / {{ totalPages }} 页</p>

    <div class="admin-page__table card admin-page__table--deposit">
      <div class="admin-page__thead">
        <span>用户</span>
        <span>到账 (USDT)</span>
        <span>赠送</span>
        <span>应付</span>
        <span>方式</span>
        <span>状态</span>
        <span>时间</span>
        <span>操作</span>
      </div>
      <div v-if="!orders.length" class="admin-page__empty">{{ emptyText }}</div>
      <div v-for="o in orders" :key="o.id" class="admin-page__row">
        <span>
          <button type="button" class="admin-page__link" @click="openUserHistory(o.userId)">
            {{ o.username || `#${o.userId}` }}
          </button>
        </span>
        <span><strong>{{ o.amountBrl?.toFixed(2) }}</strong></span>
        <span>{{ o.giftBrl > 0 ? `+${o.giftBrl.toFixed(2)}` : '-' }}</span>
        <span class="text-gold">{{ o.payAmount }} {{ o.payCurrency }}</span>
        <span>{{ methodText(o) }}</span>
        <span><span class="adm-status" :class="`adm-status--${o.status}`">{{ statusLabel[o.status] || o.status }}</span></span>
        <span>{{ formatTime(o.createdAt) }}</span>
        <span class="admin-page__row-actions">
          <template v-if="o.status === 'pending'">
            <button type="button" class="btn btn--primary btn--sm" @click="startConfirm(o.id)">确认到账</button>
            <button type="button" class="btn btn--danger btn--sm" @click="rejectOrder(o.id)">拒绝到账</button>
          </template>
          <small v-else-if="o.txHash" class="text-muted">{{ o.txHash.slice(0, 16) }}…</small>
        </span>
      </div>
      <div class="admin-page__pager">
        <div class="admin-page__pager-meta">
          共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页
        </div>
        <div class="admin-page__pager-size">
          <span>每页</span>
          <select v-model.number="pageSize" @change="onPageSizeChange">
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
            <option :value="100">100</option>
          </select>
        </div>
        <div class="admin-page__pager-nav">
          <button type="button" class="btn btn--ghost btn--sm" :disabled="page <= 1 || loading" @click="goPage(1)">首页</button>
          <button type="button" class="btn btn--ghost btn--sm" :disabled="page <= 1 || loading" @click="goPage(page - 1)">上一页</button>
          <template v-for="(n, idx) in pageNumbers" :key="n">
            <span
              v-if="idx > 0 && n - pageNumbers[idx - 1] > 1"
              class="admin-page__pager-ellipsis"
            >…</span>
            <button
              type="button"
              class="btn btn--sm"
              :class="n === page ? 'btn--primary' : 'btn--ghost'"
              :disabled="loading"
              @click="goPage(n)"
            >{{ n }}</button>
          </template>
          <button type="button" class="btn btn--ghost btn--sm" :disabled="page >= totalPages || loading" @click="goPage(page + 1)">下一页</button>
          <button type="button" class="btn btn--ghost btn--sm" :disabled="page >= totalPages || loading" @click="goPage(totalPages)">末页</button>
        </div>
      </div>
    </div>

    <div v-if="confirmId" class="admin-page__modal card">
      <h3>确认充值 #{{ confirmId }}</h3>
      <p class="text-muted">确认后系统将充值本金与赠送金额入账。如有链上交易哈希可填写：</p>
      <label>
        交易哈希 (可选)
        <input v-model="txHashInput" placeholder="Tron tx hash 或留空" />
      </label>
      <div class="admin-page__actions">
        <button type="button" class="btn btn--primary" @click="confirmOrder">确认到账</button>
        <button type="button" class="btn btn--ghost" @click="cancelConfirm">取消</button>
      </div>
    </div>

    <div v-if="userPanel" class="admin-page__user-panel card">
      <div class="admin-page__user-head">
        <h3>用户充值记录 — {{ userPanel.user.username }}</h3>
        <button type="button" class="btn btn--ghost btn--sm" @click="closeUserPanel">关闭</button>
      </div>
      <p class="text-muted">
        用户ID: {{ userPanel.user.id }} · 余额 {{ Number(userPanel.user.balance).toFixed(2) }}
        · 累计充值 {{ userPanel.totalDeposited?.toFixed(2) }}
      </p>
      <div class="admin-page__user-list">
        <div v-for="item in userPanel.items" :key="item.id" class="admin-page__user-row">
          <span>{{ formatTime(item.createdAt) }}</span>
          <span>{{ item.amountBrl?.toFixed(2) }} USDT{{ item.giftBrl > 0 ? ` +${item.giftBrl} 赠送` : '' }}</span>
          <span>{{ methodText(item) }}</span>
          <span class="adm-status" :class="`adm-status--${item.status}`">{{ statusLabel[item.status] || item.status }}</span>
        </div>
        <p v-if="!userPanel.items.length" class="text-muted">该用户暂无充值记录</p>
      </div>
    </div>

    <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page__table--deposit {
  .admin-page__thead,
  .admin-page__row {
    grid-template-columns: 1fr 0.8fr 0.6fr 0.9fr 0.7fr 0.7fr 1.2fr 210px;
    min-width: 1100px;
  }

  .admin-page__row-actions {
    flex-direction: row;
    flex-wrap: wrap;
    min-width: 200px;
  }
}
</style>
