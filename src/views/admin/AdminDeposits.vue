<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElDatePicker, ElPagination } from 'element-plus'
import { adminApi } from '@/api/admin'
import { formatAdminTime } from '@/utils/datetime'

const filterStatus = ref('pending')
const searchUser = ref('')
const dateRange = ref(null)
const orders = ref([])
const pendingCount = ref(0)
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const msg = ref('')
const loading = ref(false)
const txHashInput = ref('')
const confirmId = ref(null)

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
    const [from, to] = dateRange.value || []
    const res = await adminApi.deposits.list({
      status: filterStatus.value || undefined,
      username: searchUser.value.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    orders.value = res.data.items || []
    total.value = Number(res.data.total) || 0
    pendingCount.value = res.data.pendingCount || 0
    page.value = Number(res.data.page) || page.value
    pageSize.value = Number(res.data.pageSize) || pageSize.value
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

function onRangeChange() {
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
  } catch (e) {
    alert(e.message)
  }
}

function formatTime(v) {
  return formatAdminTime(v)
}

function hasNotify(o) {
  const n = o?.notify
  if (!n || typeof n !== 'object') return false
  return Boolean(
    n.platformOrderNo
    || n.merchantOrderNo
    || n.orderAmount
    || n.orderFee
    || n.orderStatus === 0
    || n.orderStatus
    || n.payTime
    || n.createTime,
  )
}

function notifyStatusText(v) {
  const n = Number(v)
  if (n === 10) return '10 已支付'
  if (n === 0) return '0 未支付'
  if (n === 12) return '12 已退款'
  if (v === '' || v == null) return '-'
  return String(v)
}

function notifyUnix(sec) {
  const n = Number(sec)
  if (!n) return '-'
  return formatAdminTime(n * 1000)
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
        <ElDatePicker
          v-model="dateRange"
          type="daterange"
          unlink-panels
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          clearable
          @change="onRangeChange"
        />
        <input v-model="searchUser" placeholder="搜索用户名" @keyup.enter="onSearch" />
        <button type="button" class="btn btn--primary btn--sm" @click="onSearch">搜索</button>
      </div>
    </div>

    <div class="admin-page__table card admin-page__table--deposit">
      <div class="admin-page__table-scroll">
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
        <div v-for="o in orders" :key="o.id" class="admin-page__block">
          <div class="admin-page__row">
            <span>{{ o.username || `#${o.userId}` }}</span>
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
              <small v-else-if="o.txHash" class="text-muted admin-page__hash" :title="o.txHash">{{ o.txHash.slice(0, 16) }}…</small>
            </span>
          </div>
          <div v-if="hasNotify(o)" class="admin-page__notify">
            <span>平台单号 {{ o.notify.platformOrderNo || '-' }}</span>
            <span>商户单号 {{ o.notify.merchantOrderNo || o.id }}</span>
            <span>金额 {{ o.notify.orderAmount || '-' }}</span>
            <span>手续费 {{ o.notify.orderFee || '-' }}</span>
            <span>状态 {{ notifyStatusText(o.notify.orderStatus) }}</span>
            <span>付款 {{ notifyUnix(o.notify.payTime) }}</span>
            <span>创建 {{ notifyUnix(o.notify.createTime) }}</span>
          </div>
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

    <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page {
  max-width: 1240px;
}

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

  .admin-page__block {
    border-bottom: 1px solid var(--adm-row-border);
  }

  .admin-page__hash {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: 'SF Mono', Consolas, monospace;
    font-size: 11px;
  }

  .admin-page__notify {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 16px 10px;
    font-size: 11px;
    color: var(--adm-text-3, #8a8378);

    span {
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--adm-perm-bg, rgba(28, 25, 20, 0.04));
    }
  }
}

.admin-page__search {
  flex-wrap: wrap;

  :deep(.el-date-editor) {
    width: 260px;
    max-width: 100%;
  }
}
</style>
