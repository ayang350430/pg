<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElPagination } from 'element-plus'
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
const approveId = ref(null)
const userPanel = ref(null)

const statusLabel = {
  pending: '待审核',
  completed: '已完成',
  failed: '已拒绝',
}

async function load() {
  loading.value = true
  try {
    const res = await adminApi.withdrawals.list({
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

function onCurrentChange() {
  load()
}

function onPageSizeChange() {
  page.value = 1
  load()
}

async function openUserHistory(userId) {
  const res = await adminApi.withdrawals.userHistory(userId)
  userPanel.value = res.data
}

function closeUserPanel() {
  userPanel.value = null
}

function startApprove(id) {
  approveId.value = id
  txHashInput.value = ''
}

function cancelApprove() {
  approveId.value = null
  txHashInput.value = ''
}

async function confirmApprove() {
  if (!approveId.value) return
  try {
    await adminApi.withdrawals.approve(approveId.value, txHashInput.value.trim() || undefined)
    msg.value = '已通过，USDT 将划入用户 Web3 地址'
    cancelApprove()
    await load()
    if (userPanel.value) await openUserHistory(userPanel.value.user.id)
  } catch (e) {
    alert(e.message)
  }
}

async function rejectOrder(id) {
  const reason = prompt('拒绝原因（可选）', '审核未通过')
  if (reason === null) return
  try {
    await adminApi.withdrawals.reject(id, reason || 'rejected')
    msg.value = '已拒绝，金额已退回用户余额'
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
        <span v-if="pendingCount" class="admin-page__badge">{{ pendingCount }} 待处理</span>
        <button
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: filterStatus === 'pending' }"
          @click="applyFilter('pending')"
        >
          待审核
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
          :class="{ active: filterStatus === 'failed' }"
          @click="applyFilter('failed')"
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

    <div class="admin-page__table card admin-page__table--withdraw">
      <div class="admin-page__table-scroll">
        <div class="admin-page__thead">
          <span>用户</span>
          <span>金额 (USDT)</span>
          <span>出款</span>
          <span>Web3 地址</span>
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
          <span>
            <strong>{{ o.amountBrl?.toFixed(2) }} USDT</strong>
            <small v-if="o.feeBrl">手续费 {{ o.feeBrl?.toFixed(2) }} USDT</small>
          </span>
          <span class="text-gold">{{ o.payAmount }} {{ o.payCurrency }}</span>
          <span><code>{{ o.toAddress }}</code></span>
          <span><span class="adm-status" :class="`adm-status--${o.status}`">{{ statusLabel[o.status] || o.status }}</span></span>
          <span>{{ formatTime(o.createdAt) }}</span>
          <span class="admin-page__row-actions">
            <template v-if="o.status === 'pending'">
              <button type="button" class="btn btn--primary btn--sm" @click="startApprove(o.id)">同意</button>
              <button type="button" class="btn btn--danger btn--sm" @click="rejectOrder(o.id)">拒绝</button>
            </template>
            <small v-else-if="o.txHash" class="text-muted">{{ o.txHash.slice(0, 16) }}…</small>
          </span>
        </div>
      </div>
      <div class="admin-page__pager">
        <ElPagination
          background
          small
          layout="total, sizes, prev, pager, next, jumper"
          :pager-count="7"
          :total="total"
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          @current-change="onCurrentChange"
          @size-change="onPageSizeChange"
        />
      </div>
    </div>

    <div v-if="approveId" class="admin-page__modal card">
      <h3>确认提现 #{{ approveId }}</h3>
      <p class="text-muted">同意后系统将标记为已打款至用户 Web3 地址。如有链上交易哈希可填写：</p>
      <label>
        交易哈希 (可选)
        <input v-model="txHashInput" placeholder="Tron tx hash" />
      </label>
      <div class="admin-page__actions">
        <button type="button" class="btn btn--primary" @click="confirmApprove">确认同意</button>
        <button type="button" class="btn btn--ghost" @click="cancelApprove">取消</button>
      </div>
    </div>

    <div v-if="userPanel" class="admin-page__user-panel card">
      <div class="admin-page__user-head">
        <h3>用户提现记录 — {{ userPanel.user.username }}</h3>
        <button type="button" class="btn btn--ghost btn--sm" @click="closeUserPanel">关闭</button>
      </div>
      <p class="text-muted">
        用户ID: {{ userPanel.user.id }} · 余额 {{ Number(userPanel.user.balance).toFixed(2) }} USDT
        · 累计提现 {{ userPanel.totalWithdrawn?.toFixed(2) }} USDT
      </p>
      <div class="admin-page__user-list">
        <div v-for="item in userPanel.items" :key="item.id" class="admin-page__user-row">
          <span>{{ formatTime(item.createdAt) }}</span>
          <span>{{ item.amountBrl?.toFixed(2) }} → {{ item.payAmount }} USDT</span>
          <code>{{ item.toAddress }}</code>
          <span class="adm-status" :class="`adm-status--${item.status}`">{{ statusLabel[item.status] || item.status }}</span>
        </div>
        <p v-if="!userPanel.items.length" class="text-muted">该用户暂无提现记录</p>
      </div>
    </div>

    <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';
</style>
