<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { adminApi } from '@/api/admin'
import { useAdminTheme } from '@/composables/useAdminTheme'

const { shellClass } = useAdminTheme()

const items = ref([])
const guests = ref([])
const stats = ref({ onlineUsers: 0, onlineSessions: 0, guests: 0, registered: 0 })
const search = ref('')
const onlineOnly = ref(false)
const loading = ref(false)
const lastUpdate = ref('')
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const totalPages = ref(1)

const balanceModal = ref(null)
const balanceForm = ref({ wallet: 'main', mode: 'add', amount: '', memo: '' })
const rtpModal = ref(null)
const rtpRows = ref([])
const rtpLoading = ref(false)
const rtpHelpOpen = ref(false)
const rtpCanControl = ref(false)
const rtpUpstreamReady = ref(false)
const actingId = ref(null)

/** 页面提示：浮动弹窗（替代原来的绿色横条 / alert） */
const toast = ref({ show: false, type: 'success', text: '' })
let toastTimer = null

/** 确认弹窗（替代浏览器 confirm） */
const confirmDlg = ref({
  open: false,
  title: '请确认',
  message: '',
  confirmText: '确定',
  cancelText: '取消',
  resolve: null,
})

function showToast(type, text, ms = 3200) {
  const body = stripRtpCodes(String(text || '').trim())
  if (!body) return
  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  toast.value = { show: true, type: type === 'error' ? 'error' : (type === 'info' ? 'info' : 'success'), text: body }
  toastTimer = setTimeout(() => {
    toast.value = { ...toast.value, show: false }
    toastTimer = null
  }, ms)
}

function askConfirm({ title = '请确认', message = '', confirmText = '确定', cancelText = '取消' } = {}) {
  return new Promise((resolve) => {
    confirmDlg.value = {
      open: true,
      title,
      message,
      confirmText,
      cancelText,
      resolve,
    }
  })
}

function resolveConfirm(ok) {
  const fn = confirmDlg.value.resolve
  confirmDlg.value = { ...confirmDlg.value, open: false, resolve: null }
  if (typeof fn === 'function') fn(!!ok)
}

const selectedUserIds = ref(new Set())
const batchRtpOpen = ref(false)
const batchRtpLoading = ref(false)
const batchRtpForm = ref({
  scope: 'selected',
  rtp: 0,
  // 默认只改 PG Soft：多数人只进过 PG；多厂商需各自进入过才能设置
  apiCodes: ['PGS'],
})
const batchRtpResult = ref(null)
const batchJobId = ref('')
const batchJobStatus = ref('')
let batchPollTimer = null

const previewBalance = computed(() => {
  if (!balanceModal.value) return 0
  const base = balanceForm.value.wallet === 'game'
    ? balanceModal.value.gameBalance
    : balanceModal.value.balance
  const raw = Number(balanceForm.value.amount) || 0
  const delta = balanceForm.value.mode === 'sub' ? -raw : raw
  return Math.max(0, Math.round((base + delta) * 100) / 100)
})

let pollTimer = null

function formatTime(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

async function load(silent = false) {
  if (!silent) loading.value = true
  try {
    const res = await adminApi.users.list({
      q: search.value.trim() || undefined,
      onlineOnly: onlineOnly.value ? '1' : undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    items.value = res.data.items || []
    guests.value = res.data.guests || []
    stats.value = res.data.stats || {}
    total.value = Number(res.data.total) || 0
    page.value = Number(res.data.page) || page.value
    pageSize.value = Number(res.data.pageSize) || pageSize.value
    totalPages.value = Number(res.data.totalPages) || 1
    lastUpdate.value = new Date().toLocaleTimeString('zh-CN')
    // 调余额弹窗打开时同步最新余额，避免进游后仍显示旧数字
    if (balanceModal.value?.id) {
      const live = items.value.find((u) => u.id === balanceModal.value.id)
      if (live) {
        balanceModal.value = {
          ...balanceModal.value,
          balance: live.balance,
          gameBalance: live.gameBalance,
          giftBalance: live.giftBalance,
          gameInPlay: live.gameInPlay,
          online: live.online,
          action: live.action,
        }
      }
    }
  } catch (e) {
    if (!silent) showToast('error', e.message || '加载用户列表失败')
  } finally {
    if (!silent) loading.value = false
  }
}

function onSearch() {
  page.value = 1
  load()
}

function onOnlineOnlyChange() {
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

function openBalanceModal(user) {
  balanceModal.value = {
    ...user,
    giftBalance: Number(user.giftBalance) || 0,
    gameInPlay: Number(user.gameInPlay) || 0,
  }
  balanceForm.value = { wallet: 'game', mode: 'add', amount: '', memo: '' }
  load(true)
  pausePoll()
}

function closeBalanceModal() {
  balanceModal.value = null
  resumePoll()
}

function validateRtpInput(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 'RTP 必须是数字'
  if (n === 0) return null
  if (n < 30 || n > 90) return 'RTP 仅支持 0（系统默认）或 30–90'
  return null
}

function rtpLevelMeta(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n === 0) return { label: '系统默认', tone: 'default' }
  if (n >= 90) return { label: '高返奖', tone: 'high' }
  if (n >= 70) return { label: '中等', tone: 'mid' }
  if (n >= 50) return { label: '偏低', tone: 'low' }
  return { label: '极低', tone: 'risk' }
}

const RTP_BRAND_LABELS = {
  PGS: 'PG Soft',
  FCS: 'FC',
  PPS: 'Pragmatic',
  CQ9S: 'CQ9',
  JDBS: 'JDB',
  JILIS: 'JILI',
  WGS: 'WG',
}

function rtpBrandLabel(apiCode) {
  const code = String(apiCode || '').toUpperCase()
  return RTP_BRAND_LABELS[code] || '游戏'
}

const allRtpCodes = Object.keys(RTP_BRAND_LABELS)

const listedUsers = computed(() => items.value.filter((u) => !u.banned))
const upstreamListedUsers = computed(() => items.value.filter((u) => u.upstreamReady && !u.banned))
const batchTargetUsers = computed(() => {
  if (batchRtpForm.value.scope === 'selected') {
    return items.value.filter((u) => selectedUserIds.value.has(u.id))
  }
  if (batchRtpForm.value.scope === 'upstream_listed') return upstreamListedUsers.value
  return listedUsers.value
})
const batchTargetCount = computed(() => batchTargetUsers.value.length)
const allVisibleSelected = computed(() => {
  const visible = items.value.filter((u) => !u.banned)
  return visible.length > 0 && visible.every((u) => selectedUserIds.value.has(u.id))
})

function isUserSelected(id) {
  return selectedUserIds.value.has(id)
}

function toggleSelectUser(id, checked) {
  const next = new Set(selectedUserIds.value)
  if (checked) next.add(id)
  else next.delete(id)
  selectedUserIds.value = next
}

function toggleSelectAll(checked) {
  const next = new Set(selectedUserIds.value)
  const visibleIds = items.value.filter((u) => !u.banned).map((u) => u.id)
  if (checked) visibleIds.forEach((id) => next.add(id))
  else visibleIds.forEach((id) => next.delete(id))
  selectedUserIds.value = next
}

function toggleBatchApiCode(code) {
  const codes = [...batchRtpForm.value.apiCodes]
  const idx = codes.indexOf(code)
  if (idx >= 0) {
    if (codes.length <= 1) return
    codes.splice(idx, 1)
  } else {
    codes.push(code)
  }
  batchRtpForm.value.apiCodes = codes.sort(
    (a, b) => allRtpCodes.indexOf(a) - allRtpCodes.indexOf(b),
  )
}

function setBatchRtpBanner(type, text) {
  if (!text) return
  showToast(type === 'error' ? 'error' : 'success', text)
}

function resolveBatchUserIds() {
  return batchTargetUsers.value.map((u) => u.id)
}

function openBatchRtpModal() {
  batchRtpOpen.value = true
  batchRtpResult.value = null
  batchRtpForm.value = {
    scope: selectedUserIds.value.size ? 'selected' : 'upstream_listed',
    rtp: 0,
    apiCodes: ['PGS'],
  }
  pausePoll()
}

function closeBatchRtpModal() {
  batchRtpOpen.value = false
  batchRtpResult.value = null
  resumePoll()
}

function stopBatchPoll() {
  if (batchPollTimer) {
    clearInterval(batchPollTimer)
    batchPollTimer = null
  }
}

async function pollBatchJobOnce(jobId) {
  try {
    const res = await adminApi.users.rtpBatchJob(jobId)
    const data = res.data || {}
    batchJobStatus.value = data.status || ''
    batchRtpResult.value = data
    if (data.status === 'running' || data.status === 'queued') {
      // 执行中不反复弹窗，避免刷屏；完成/失败再提示
      return false
    }
    if (data.status === 'done') {
      const s = data.summary || {}
      showToast('success', data.message
        || `群体返奖完成：成功 ${s.saved ?? 0} 人，跳过 ${s.skipped ?? 0} 人，失败 ${s.partial ?? 0} 人`, 5000)
      for (const row of data.users || []) {
        if (row.ok || row.skipped) syncUserUpstreamInList(row.userId, true)
      }
      await load(true)
      return true
    }
    if (data.status === 'error') {
      showToast('error', data.message || '群体返奖失败')
      return true
    }
  } catch (e) {
    showToast('error', e.message || '查询批量任务失败')
    return true
  }
  return false
}

function startBatchPoll(jobId) {
  stopBatchPoll()
  batchJobId.value = jobId
  batchPollTimer = setInterval(async () => {
    const done = await pollBatchJobOnce(jobId)
    if (done) stopBatchPoll()
  }, 2000)
  pollBatchJobOnce(jobId)
}

async function confirmBatchRtp() {
  const userIds = resolveBatchUserIds()
  if (!userIds.length) {
    setBatchRtpBanner('error', '当前范围下没有可调控的用户')
    return
  }
  const err = validateRtpInput(batchRtpForm.value.rtp)
  if (err) {
    setBatchRtpBanner('error', err)
    return
  }
  if (!batchRtpForm.value.apiCodes.length) {
    setBatchRtpBanner('error', '请至少选择一个厂商')
    return
  }
  const scopeLabel = {
    selected: '勾选用户',
    listed: '当前页',
    upstream_listed: '当前页已进游戏用户',
  }[batchRtpForm.value.scope] || '用户'
  const vendorLabel = batchRtpForm.value.apiCodes.map((c) => rtpBrandLabel(c)).join('、')
  const tip = `将对 ${userIds.length} 名${scopeLabel}批量设置 RTP ${batchRtpForm.value.rtp}（${vendorLabel}）。提交后由后台执行，页面不会卡住。确定继续？`
  const ok = await askConfirm({
    title: '群体返奖确认',
    message: tip,
    confirmText: '开始执行',
  })
  if (!ok) return

  batchRtpLoading.value = true
  batchRtpResult.value = null
  try {
    const res = await adminApi.users.rtpBatchSave({
      userIds,
      rtp: Number(batchRtpForm.value.rtp),
      apiCodes: batchRtpForm.value.apiCodes,
    })
    const jobId = res.data?.jobId
    showToast('success', res.data?.message || `群体返奖已提交后台（${userIds.length} 人）`)
    closeBatchRtpModal()
    if (jobId) startBatchPoll(jobId)
  } catch (e) {
    showToast('error', e.message || '批量返奖提交失败')
  } finally {
    batchRtpLoading.value = false
  }
}

function stripRtpCodes(text) {
  return String(text || '')
    .replace(/\b(PGS|FCS|PPS|CQ9S|JDBS|JILIS|WGS|AGS)\b\s*[：:：]?\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function setRtpBanner(type, text) {
  if (!text) return
  showToast(type === 'error' ? 'error' : (type === 'success' ? 'success' : 'info'), text)
}

function isSoftRtpError(text) {
  return /未进过该厂商|从未登陆|从未登录|尚未进入/i.test(String(text || ''))
}

function absorbPanelErrors(rows) {
  const hardErrors = rows.map((r) => r.error).filter((e) => e && !isSoftRtpError(e))
  const softCount = rows.filter((r) => r.neverLoggedIn || isSoftRtpError(r.error)).length
  const okCount = rows.filter((r) => !r.error && !r.neverLoggedIn).length

  // 未进过某厂商是常态：不盖顶部大红条；成功厂商照常显示数值
  if (!hardErrors.length) {
    if (softCount && okCount) {
      setRtpBanner('success', `已获取 ${okCount} 个厂商；另有 ${softCount} 个厂商尚未进入过（需分别进一次游戏）`)
    } else if (softCount && !okCount) {
      setRtpBanner('error', '该玩家尚未进入过这些厂商的游戏；进过 PG 只对 PG Soft 生效，其他厂商需分别进入一次')
    } else {
      setRtpBanner('', '')
    }
    return rows.map((r) => ({
      ...r,
      error: r.neverLoggedIn || isSoftRtpError(r.error) ? '未进过该厂商' : (r.error || ''),
    }))
  }

  const uniqueHard = [...new Set(hardErrors)]
  if (uniqueHard.length === 1 && hardErrors.length === rows.length) {
    setRtpBanner('error', uniqueHard[0])
    return rows.map((r) => ({ ...r, error: '' }))
  }
  setRtpBanner('', '')
  return rows
}

function syncUserUpstreamInList(userId, upstreamReady) {
  const idx = items.value.findIndex((u) => u.id === userId)
  if (idx >= 0) items.value[idx] = { ...items.value[idx], upstreamReady: !!upstreamReady }
}

function applyRtpPanelResponse(res) {
  rtpCanControl.value = !!res.data?.canControlRtp
  rtpUpstreamReady.value = !!res.data?.upstreamReady
  if (rtpModal.value && res.data?.upstreamReady != null) {
    syncUserUpstreamInList(rtpModal.value.id, res.data.upstreamReady)
    rtpModal.value = { ...rtpModal.value, upstreamReady: !!res.data.upstreamReady }
  }
  const rows = (res.data.interfaces || []).map((row) => ({
    apiCode: row.apiCode,
    rtp: row.rtp ?? 0,
    loading: false,
    saving: false,
    saved: false,
    neverLoggedIn: !!row.neverLoggedIn || isSoftRtpError(row.error),
    error: stripRtpCodes(row.error || ''),
  }))
  rtpRows.value = absorbPanelErrors(rows)
}

async function openRtpModal(user) {
  rtpModal.value = user
  rtpRows.value = []
  rtpLoading.value = true
  rtpHelpOpen.value = false
  rtpCanControl.value = false
  rtpUpstreamReady.value = !!user.upstreamReady
  setRtpBanner('', '')
  pausePoll()
  try {
    const res = await adminApi.users.rtpPanel(user.id)
    applyRtpPanelResponse(res)
  } catch (e) {
    setRtpBanner('error', e.message)
    rtpRows.value = []
  } finally {
    rtpLoading.value = false
  }
}

async function reloadRtpPanel() {
  if (!rtpModal.value) return
  rtpLoading.value = true
  setRtpBanner('', '')
  try {
    const res = await adminApi.users.rtpPanel(rtpModal.value.id)
    applyRtpPanelResponse(res)
  } catch (e) {
    setRtpBanner('error', e.message)
  } finally {
    rtpLoading.value = false
  }
}

function closeRtpModal() {
  rtpModal.value = null
  rtpRows.value = []
  rtpCanControl.value = false
  rtpUpstreamReady.value = false
  setRtpBanner('', '')
  resumePoll()
}

async function fetchRtpRow(row) {
  if (!rtpModal.value || !rtpCanControl.value) return
  row.loading = true
  row.error = ''
  try {
    const res = await adminApi.users.rtpGet(rtpModal.value.id, row.apiCode)
    row.rtp = res.data.rtp ?? 0
    row.saved = false
    setRtpBanner('success', `已获取 ${rtpBrandLabel(row.apiCode)}：RTP ${row.rtp}`)
  } catch (e) {
    row.error = e.message
    setRtpBanner('error', e.message)
  } finally {
    row.loading = false
  }
}

async function saveRtpRow(row) {
  if (!rtpModal.value || !rtpCanControl.value) return
  const err = validateRtpInput(row.rtp)
  if (err) {
    row.error = err
    setRtpBanner('error', err)
    return
  }
  row.saving = true
  row.error = ''
  try {
    const res = await adminApi.users.rtpSave(rtpModal.value.id, row.apiCode, Number(row.rtp))
    row.rtp = res.data.rtp ?? row.rtp
    row.saved = true
    setRtpBanner('success', `已保存 ${rtpBrandLabel(row.apiCode)}：RTP ${row.rtp}`)
  } catch (e) {
    row.error = e.message
    setRtpBanner('error', e.message)
  } finally {
    row.saving = false
  }
}

function pausePoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function resumePoll() {
  if (!pollTimer) pollTimer = setInterval(() => load(true), 3000)
}

async function confirmBalance() {
  if (!balanceModal.value) return
  const raw = Number(balanceForm.value.amount)
  if (!raw || raw <= 0) {
    showToast('error', '请输入大于 0 的金额')
    return
  }
  actingId.value = balanceModal.value.id
  try {
    // 扣款前强制拉最新余额，避免弹窗数字落后于进游/提回
    await load(true)
    const live = items.value.find((u) => u.id === balanceModal.value.id) || balanceModal.value
    const base = balanceForm.value.wallet === 'game'
      ? Number(live.gameBalance) || 0
      : Number(live.balance) || 0
    if (balanceForm.value.mode === 'sub' && raw > base + 0.0001) {
      const inPlay = Number(live.gameInPlay) || 0
      showToast(
        'error',
        inPlay >= 0.01
          ? `余额不足：本地仅 ${base.toFixed(2)} USDT（对局中 ${inPlay.toFixed(2)}，请先提回）`
          : `余额不足：当前仅 ${base.toFixed(2)} USDT，请按最新余额扣款`,
      )
      return
    }
    const amount = balanceForm.value.mode === 'sub' ? -raw : raw
    const res = await adminApi.users.adjustBalance(balanceModal.value.id, {
      wallet: balanceForm.value.wallet,
      amount,
      memo: balanceForm.value.memo.trim() || undefined,
    })
    showToast('success', `已${amount > 0 ? '增加' : '扣减'} ${Math.abs(amount).toFixed(2)} USDT`)
    if (res.data?.user) {
      const idx = items.value.findIndex((u) => u.id === res.data.user.id)
      if (idx >= 0) items.value[idx] = res.data.user
    }
    closeBalanceModal()
    await load(true)
  } catch (e) {
    showToast('error', e.message)
  } finally {
    actingId.value = null
  }
}

async function toggleBan(user) {
  const banned = !user.banned
  const tip = banned
    ? `确定封禁用户「${user.username}」？封禁后将强制下线且无法登录。`
    : `确定解封用户「${user.username}」？`
  const ok = await askConfirm({
    title: banned ? '封禁用户' : '解封用户',
    message: tip,
    confirmText: banned ? '确认封禁' : '确认解封',
  })
  if (!ok) return
  actingId.value = user.id
  try {
    const res = await adminApi.users.ban(user.id, banned)
    showToast('success', banned ? `已封禁 ${user.username}` : `已解封 ${user.username}`)
    if (res.data?.user) {
      const idx = items.value.findIndex((u) => u.id === user.id)
      if (idx >= 0) items.value[idx] = res.data.user
    }
  } catch (e) {
    showToast('error', e.message)
  } finally {
    actingId.value = null
  }
}

onMounted(() => {
  load()
  resumePoll()
})

onUnmounted(() => {
  pausePoll()
  stopBatchPoll()
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="admin-page">
    <h2 class="admin-page__title">
      前台用户
      <span class="admin-page__badge">实时 · 每 3 秒刷新</span>
    </h2>
    <p class="admin-page__subtitle">搜索用户、封禁账号、调整余额；返奖走星汇 /ley/get_rtp、/ley/edit_rtp；90 秒内无心跳视为离线</p>

    <div class="admin-page__stats">
      <div class="admin-page__stat card">
        <strong>{{ stats.registered }}</strong>
        <span>注册用户</span>
      </div>
      <div class="admin-page__stat card admin-page__stat--online">
        <strong>{{ stats.onlineUsers }}</strong>
        <span>在线用户</span>
      </div>
      <div class="admin-page__stat card">
        <strong>{{ stats.onlineSessions }}</strong>
        <span>活跃会话</span>
      </div>
      <div class="admin-page__stat card">
        <strong>{{ stats.guests }}</strong>
        <span>访客在线</span>
      </div>
    </div>

    <div class="admin-page__toolbar card">
      <input
        v-model="search"
        type="search"
        placeholder="搜索用户名 / ID / 手机号"
        @keyup.enter="onSearch"
      />
      <button class="btn btn--primary btn--sm" type="button" @click="onSearch">搜索</button>
      <label class="admin-page__check">
        <input v-model="onlineOnly" type="checkbox" @change="onOnlineOnlyChange" />
        仅显示在线
      </label>
      <button class="btn btn--ghost btn--sm" type="button" @click="load">刷新</button>
      <button
        class="btn btn--primary btn--sm"
        type="button"
        title="批量设置多名用户返奖"
        @click="openBatchRtpModal"
      >
        群体控制
        <span v-if="selectedUserIds.size" class="admin-page__batch-badge">{{ selectedUserIds.size }}</span>
      </button>
      <span v-if="lastUpdate" class="admin-page__time">更新于 {{ lastUpdate }}</span>
    </div>

    <div class="admin-page__table-wrap card">
      <table class="admin-page__table">
        <thead>
          <tr>
            <th class="admin-page__col-check">
              <input
                type="checkbox"
                :checked="allVisibleSelected"
                :disabled="!items.length"
                title="全选当前页（不含已封禁）"
                @change="toggleSelectAll($event.target.checked)"
              />
            </th>
            <th>在线</th>
            <th>用户</th>
            <th>账户</th>
            <th>上游</th>
            <th>余额</th>
            <th>正在做什么</th>
            <th>最后活跃</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !items.length">
            <td colspan="9" class="admin-page__empty">加载中…</td>
          </tr>
          <tr v-else-if="!items.length">
            <td colspan="9" class="admin-page__empty">暂无匹配用户</td>
          </tr>
          <tr
            v-for="u in items"
            :key="u.id"
            :class="{ 'row-online': u.online, 'row-banned': u.banned, 'row-selected': isUserSelected(u.id) }"
          >
            <td class="admin-page__col-check">
              <input
                type="checkbox"
                :checked="isUserSelected(u.id)"
                :disabled="u.banned"
                @change="toggleSelectUser(u.id, $event.target.checked)"
              />
            </td>
            <td>
              <span class="admin-page__dot" :class="u.online ? 'online' : 'offline'" />
              {{ u.online ? '在线' : '离线' }}
            </td>
            <td>
              <strong>{{ u.username }}</strong>
              <small>#{{ u.id }} · {{ u.vipName || `VIP${u.vipLevel}` }}</small>
            </td>
            <td>
              <span v-if="u.banned" class="admin-page__tag banned">已封禁</span>
              <span v-else class="admin-page__tag ok">正常</span>
            </td>
            <td>
              <span
                v-if="u.upstreamReady"
                class="admin-page__tag upstream-ready"
                title="玩家已启动过游戏；匹配星汇会员后可调控返奖"
              >
                已进游戏
              </span>
              <span
                v-else
                class="admin-page__tag upstream-pending"
                title="仅本地注册，需先启动并进入任意游戏开通上游账号"
              >
                未进游戏
              </span>
            </td>
            <td>
              <div>主: {{ u.balance.toFixed(2) }} USDT</div>
              <small>游戏: {{ u.gameBalance.toFixed(2) }} USDT</small>
            </td>
            <td>
              <span class="admin-page__action">{{ u.pageLabel }}</span>
              <small>{{ u.path || '—' }}</small>
            </td>
            <td>{{ formatTime(u.lastSeen) }}</td>
            <td class="admin-page__ops">
              <button
                class="btn btn--ghost btn--sm"
                type="button"
                :disabled="actingId === u.id"
                :title="u.upstreamReady ? '调控返奖' : '玩家需先进入游戏开通上游账号'"
                @click="openRtpModal(u)"
              >
                返奖控制
              </button>
              <button
                class="btn btn--ghost btn--sm"
                type="button"
                :disabled="actingId === u.id"
                @click="openBalanceModal(u)"
              >
                调余额
              </button>
              <button
                class="btn btn--sm"
                :class="u.banned ? 'btn--primary' : 'btn--danger'"
                type="button"
                :disabled="actingId === u.id"
                @click="toggleBan(u)"
              >
                {{ u.banned ? '解封' : '封禁' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="admin-page__pager">
        <div class="admin-page__pager-meta">
          共 {{ total }} 人 · 第 {{ page }} / {{ totalPages }} 页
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

    <div v-if="guests.length" class="admin-page__guests card">
      <h3>访客会话（未登录）</h3>
      <ul>
        <li v-for="g in guests" :key="g.clientId">
          <span class="admin-page__dot online" />
          {{ g.pageLabel }} · {{ g.path }}
          <small>{{ formatTime(g.lastSeen) }}</small>
        </li>
      </ul>
    </div>

    <Teleport to="body">
      <div v-if="balanceModal" class="adm-dialog-root admin-shell" :class="shellClass">
        <div class="adm-dialog-overlay" @click="closeBalanceModal" />
        <div class="adm-dialog" role="dialog" aria-modal="true">
          <header class="adm-dialog__head">
            <div class="adm-dialog__head-text">
              <span class="adm-dialog__eyebrow">余额调整</span>
              <h3>{{ balanceModal.username }}</h3>
            </div>
            <button type="button" class="adm-dialog__close" aria-label="关闭" @click="closeBalanceModal">×</button>
          </header>

          <div class="adm-dialog__balances">
            <div
              class="adm-dialog__bal-card"
              :class="{ active: balanceForm.wallet === 'main' }"
              @click="balanceForm.wallet = 'main'"
            >
              <span>主账户</span>
              <strong>{{ Number(balanceModal.balance || 0).toFixed(2) }} USDT</strong>
            </div>
            <div
              class="adm-dialog__bal-card"
              :class="{ active: balanceForm.wallet === 'game' }"
              @click="balanceForm.wallet = 'game'"
            >
              <span>游戏账户</span>
              <strong>{{ Number(balanceModal.gameBalance || 0).toFixed(2) }} USDT</strong>
            </div>
          </div>
          <p v-if="Number(balanceModal.gameInPlay) > 0" class="adm-dialog__hint warn">
            对局中锁定 {{ Number(balanceModal.gameInPlay).toFixed(2) }} USDT，本地可扣金额会变少，请先让用户退出或提回。
          </p>
          <p v-if="Number(balanceModal.giftBalance) > 0" class="adm-dialog__hint">
            含赠送锁定 {{ Number(balanceModal.giftBalance).toFixed(2) }} USDT（不可提现，管理员仍可扣游戏余额）。
          </p>

          <div class="adm-dialog__segment">
            <button
              type="button"
              class="adm-dialog__seg-btn"
              :class="{ active: balanceForm.mode === 'add' }"
              @click="balanceForm.mode = 'add'"
            >
              增加 (+)
            </button>
            <button
              type="button"
              class="adm-dialog__seg-btn danger"
              :class="{ active: balanceForm.mode === 'sub' }"
              @click="balanceForm.mode = 'sub'"
            >
              扣减 (-)
            </button>
          </div>

          <label class="adm-dialog__field">
            <span>调整金额 (USDT)</span>
            <input
              v-model="balanceForm.amount"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              autofocus
            />
          </label>

          <div class="adm-dialog__preview" :class="balanceForm.mode">
            调整后余额：
            <strong>{{ previewBalance.toFixed(2) }} USDT</strong>
          </div>

          <label class="adm-dialog__field">
            <span>备注（可选）</span>
            <input v-model="balanceForm.memo" type="text" placeholder="如：活动补偿、人工扣款" />
          </label>

          <footer class="adm-dialog__foot">
            <button class="btn btn--ghost" type="button" @click="closeBalanceModal">取消</button>
            <button
              class="btn btn--primary"
              type="button"
              :disabled="actingId === balanceModal.id"
              @click="confirmBalance"
            >
              确认{{ balanceForm.mode === 'add' ? '加款' : '扣款' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="rtpModal" class="adm-dialog-root admin-shell adm-dialog-root--wide" :class="shellClass">
        <div class="adm-dialog-overlay" @click="closeRtpModal" />
        <div class="adm-dialog adm-dialog--rtp" role="dialog" aria-modal="true">
          <header class="adm-dialog__head adm-rtp-head">
            <div class="adm-dialog__head-text">
              <span class="adm-dialog__eyebrow">返奖控制</span>
              <h3>{{ rtpModal.username }}</h3>
              <p class="adm-rtp-head__meta">
                本地用户 #{{ rtpModal.id }} · RTP 支持 0 或 30–90
                <span
                  class="adm-rtp-head__upstream"
                  :class="rtpCanControl ? 'is-ready' : 'is-pending'"
                >
                  {{ rtpCanControl ? '游戏 API 已就绪，可调控' : '游戏 API 未配置' }}
                </span>
              </p>
            </div>
            <button type="button" class="adm-dialog__close" aria-label="关闭" @click="closeRtpModal">×</button>
          </header>

          <div
            v-if="!rtpLoading && !rtpCanControl"
            class="adm-rtp-upstream-warn"
          >
            <strong>游戏 API 未就绪</strong>
            <p>
              返奖控制已对接 <code>/ley/get_rtp</code>、<code>/ley/edit_rtp</code>，请检查服务器
              <code>GAME_API_ENABLED</code> / <code>GAME_API_SN</code> / <code>GAME_API_SECRET</code>。
            </p>
          </div>

          <div class="adm-rtp-toolbar">
            <button type="button" class="btn btn--ghost btn--sm" :disabled="rtpLoading" @click="reloadRtpPanel">
              {{ rtpLoading ? '刷新中…' : '刷新 RTP' }}
            </button>
          </div>

          <button type="button" class="adm-rtp-help-toggle" @click="rtpHelpOpen = !rtpHelpOpen">
            <span class="adm-rtp-help-toggle__icon">ℹ</span>
            <span>RTP 功能说明</span>
            <span class="adm-rtp-help-toggle__chev">{{ rtpHelpOpen ? '收起' : '展开' }}</span>
          </button>

          <div v-show="rtpHelpOpen" class="adm-rtp-help">
            <div class="adm-rtp-help__grid">
              <div class="adm-rtp-help__item">
                <strong>对接接口</strong>
                <p>获取用 <code>POST /ley/get_rtp</code>，修改用 <code>POST /ley/edit_rtp</code>；支持 PGS/FCS/PPS/CQ9S/JDBS/JILIS/WGS。</p>
              </div>
              <div class="adm-rtp-help__item">
                <strong>基础规则</strong>
                <p>RTP 范围 30–90，数值越小杀率越高；0 为系统默认。星汇按厂商隔离：进过 PG Soft 只对 PG Soft 可调控，FC/PP 等需分别进入一次。</p>
              </div>
              <div class="adm-rtp-help__item">
                <strong>区间参考</strong>
                <ul>
                  <li><em class="tone-high">90+</em> 平衡稳定，偶有大奖</li>
                  <li><em class="tone-mid">70–89</em> 返奖偏低，波动加大</li>
                  <li><em class="tone-low">50–69</em> 高风险，多数为输</li>
                  <li><em class="tone-risk">50 以下</em> 体验极差，不建议</li>
                </ul>
              </div>
            </div>
          </div>

          <div v-if="rtpLoading" class="adm-rtp-loading">
            <span class="adm-rtp-loading__dot" />
            <span class="adm-rtp-loading__dot" />
            <span class="adm-rtp-loading__dot" />
            <p>正在加载各厂商 RTP…</p>
          </div>

          <div v-else class="adm-rtp-list" :class="{ 'adm-rtp-list--locked': !rtpCanControl }">
            <div
              v-for="row in rtpRows"
              :key="row.apiCode"
              class="adm-rtp-row"
              :class="{
                'adm-rtp-row--error': row.error && !row.neverLoggedIn && !isSoftRtpError(row.error),
                'adm-rtp-row--soft': row.neverLoggedIn || isSoftRtpError(row.error),
                'adm-rtp-row--saved': row.saved,
              }"
            >
              <div class="adm-rtp-row__code">
                <span class="adm-rtp-badge">{{ rtpBrandLabel(row.apiCode) }}</span>
              </div>

              <div class="adm-rtp-row__value">
                <div class="adm-rtp-input-wrap">
                  <input
                    v-model.number="row.rtp"
                    type="number"
                    min="0"
                    max="90"
                    step="1"
                    placeholder="0 或 30–90"
                    class="adm-rtp-input"
                    :class="`adm-rtp-input--${rtpLevelMeta(row.rtp).tone}`"
                    :disabled="!rtpCanControl"
                    @input="row.saved = false"
                  />
                  <span
                    class="adm-rtp-level"
                    :class="`adm-rtp-level--${rtpLevelMeta(row.rtp).tone}`"
                  >
                    {{ rtpLevelMeta(row.rtp).label }}
                  </span>
                </div>
                <p
                  v-if="row.error"
                  class="adm-rtp-row__error"
                  :class="{ 'adm-rtp-row__error--soft': row.neverLoggedIn || isSoftRtpError(row.error) }"
                >{{ row.error }}</p>
              </div>

              <div class="adm-rtp-row__ops">
                <button
                  type="button"
                  class="adm-rtp-btn adm-rtp-btn--get"
                  :disabled="!rtpCanControl || row.loading || row.saving"
                  @click="fetchRtpRow(row)"
                >
                  {{ row.loading ? '获取中' : '获取' }}
                </button>
                <button
                  type="button"
                  class="adm-rtp-btn adm-rtp-btn--save"
                  :disabled="!rtpCanControl || row.loading || row.saving"
                  @click="saveRtpRow(row)"
                >
                  {{ row.saving ? '保存中' : '保存' }}
                </button>
              </div>
            </div>
          </div>

          <footer class="adm-dialog__foot adm-rtp-foot">
            <span class="adm-rtp-foot__tip">
              {{ rtpCanControl ? '修改后请点击对应行的「保存」生效（/ley/edit_rtp）' : '请先配置游戏 API 后再调控返奖' }}
            </span>
            <button class="btn btn--ghost" type="button" @click="closeRtpModal">关闭</button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="batchRtpOpen" class="adm-dialog-root admin-shell adm-dialog-root--wide" :class="shellClass">
        <div class="adm-dialog-overlay" @click="!batchRtpLoading && closeBatchRtpModal()" />
        <div class="adm-dialog adm-dialog--rtp adm-dialog--batch" role="dialog" aria-modal="true">
          <header class="adm-dialog__head adm-rtp-head">
            <div class="adm-dialog__head-text">
              <span class="adm-dialog__eyebrow">群体返奖控制</span>
              <h3>批量设置 RTP</h3>
              <p class="adm-rtp-head__meta">
                对多名用户统一设置返奖；RTP 支持 0 或 30–90
                <span class="adm-rtp-head__upstream is-ready">目标 {{ batchTargetCount }} 人</span>
              </p>
            </div>
            <button
              type="button"
              class="adm-dialog__close"
              aria-label="关闭"
              :disabled="batchRtpLoading"
              @click="closeBatchRtpModal"
            >
              ×
            </button>
          </header>

          <div class="adm-batch-scope">
            <span class="adm-batch-scope__label">作用范围</span>
            <div class="adm-batch-scope__opts">
              <label class="adm-batch-scope__opt">
                <input v-model="batchRtpForm.scope" type="radio" value="selected" :disabled="batchRtpLoading" />
                勾选用户（{{ selectedUserIds.size }}）
              </label>
              <label class="adm-batch-scope__opt">
                <input v-model="batchRtpForm.scope" type="radio" value="upstream_listed" :disabled="batchRtpLoading" />
                当前页 · 已进游戏（{{ upstreamListedUsers.length }}）
              </label>
              <label class="adm-batch-scope__opt">
                <input v-model="batchRtpForm.scope" type="radio" value="listed" :disabled="batchRtpLoading" />
                当前页全部（{{ listedUsers.length }}）
              </label>
            </div>
          </div>

          <label class="adm-dialog__field adm-batch-rtp-field">
            <span>统一 RTP 值</span>
            <div class="adm-rtp-input-wrap">
              <input
                v-model.number="batchRtpForm.rtp"
                type="number"
                min="0"
                max="90"
                step="1"
                placeholder="0 或 30–90"
                class="adm-rtp-input"
                :class="`adm-rtp-input--${rtpLevelMeta(batchRtpForm.rtp).tone}`"
                :disabled="batchRtpLoading"
              />
              <span
                class="adm-rtp-level"
                :class="`adm-rtp-level--${rtpLevelMeta(batchRtpForm.rtp).tone}`"
              >
                {{ rtpLevelMeta(batchRtpForm.rtp).label }}
              </span>
            </div>
          </label>

          <div class="adm-batch-vendors">
            <span class="adm-batch-vendors__label">厂商（可多选）</span>
            <div class="adm-batch-vendors__grid">
              <label
                v-for="code in allRtpCodes"
                :key="code"
                class="adm-batch-vendor"
                :class="{ active: batchRtpForm.apiCodes.includes(code) }"
              >
                <input
                  type="checkbox"
                  :checked="batchRtpForm.apiCodes.includes(code)"
                  :disabled="batchRtpLoading"
                  @change="toggleBatchApiCode(code)"
                />
                <span>{{ rtpBrandLabel(code) }}</span>
                <small>{{ code }}</small>
              </label>
            </div>
          </div>

          <div v-if="batchRtpLoading" class="adm-rtp-loading">
            <span class="adm-rtp-loading__dot" />
            <span class="adm-rtp-loading__dot" />
            <span class="adm-rtp-loading__dot" />
            <p>正在批量写入星汇 RTP，请稍候…</p>
          </div>

          <div v-else-if="batchRtpResult?.users?.length" class="adm-batch-result">
            <div class="adm-batch-result__head">
              <strong>执行结果</strong>
              <span>
                成功 {{ batchRtpResult.summary?.saved ?? 0 }} ·
                跳过 {{ batchRtpResult.summary?.skipped ?? 0 }} ·
                失败 {{ batchRtpResult.summary?.partial ?? 0 }}
              </span>
            </div>
            <ul>
              <li
                v-for="row in batchRtpResult.users"
                :key="row.userId"
                :class="{
                  ok: row.ok,
                  skip: row.skipped,
                  fail: !row.ok && !row.skipped,
                }"
              >
                <strong>{{ row.username || `#${row.userId}` }}</strong>
                <span>{{ row.message || (row.ok ? '已全部保存' : '失败') }}</span>
              </li>
            </ul>
          </div>

          <footer class="adm-dialog__foot adm-rtp-foot">
            <span class="adm-rtp-foot__tip">
              「已进游戏」只表示进过至少一个厂商；未进过的厂商会自动跳过。默认只改 PG Soft
            </span>
            <button class="btn btn--ghost" type="button" :disabled="batchRtpLoading" @click="closeBatchRtpModal">
              关闭
            </button>
            <button
              class="btn btn--primary"
              type="button"
              :disabled="batchRtpLoading || !batchTargetCount"
              @click="confirmBatchRtp"
            >
              {{ batchRtpLoading ? '提交中…' : `应用到 ${batchTargetCount} 人` }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <Transition name="adm-toast">
        <div
          v-if="toast.show"
          class="adm-toast"
          :class="`adm-toast--${toast.type}`"
          role="status"
        >
          {{ toast.text }}
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <div v-if="confirmDlg.open" class="adm-dialog-root admin-shell" :class="shellClass">
        <div class="adm-dialog-overlay" @click="resolveConfirm(false)" />
        <div class="adm-dialog adm-dialog--confirm" role="dialog" aria-modal="true">
          <header class="adm-dialog__head">
            <h3>{{ confirmDlg.title }}</h3>
            <button class="adm-dialog__close" type="button" aria-label="关闭" @click="resolveConfirm(false)">×</button>
          </header>
          <p class="adm-confirm-msg">{{ confirmDlg.message }}</p>
          <footer class="adm-dialog__foot">
            <button class="btn btn--ghost" type="button" @click="resolveConfirm(false)">
              {{ confirmDlg.cancelText }}
            </button>
            <button class="btn btn--primary" type="button" @click="resolveConfirm(true)">
              {{ confirmDlg.confirmText }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page__platform-token {
  margin-bottom: 16px;
  padding: 16px 18px !important;

  &-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;

    strong {
      display: block;
      font-size: 14px;
      color: var(--adm-text, #f1f5f9);
      margin-bottom: 4px;
    }

    p {
      margin: 0;
      font-size: 12px;
      color: var(--adm-text-3, #64748b);
      line-height: 1.45;
    }
  }

  &-status {
    flex-shrink: 0;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;

    &.is-on {
      color: #34d399;
      background: rgba(52, 211, 153, 0.12);
      border: 1px solid rgba(52, 211, 153, 0.28);
    }

    &.is-off {
      color: #fbbf24;
      background: rgba(251, 191, 36, 0.12);
      border: 1px solid rgba(251, 191, 36, 0.28);
    }
  }

  &-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;

    input:first-child {
      flex: 1 1 280px;
      min-width: 200px;
    }

    input:nth-child(2) {
      flex: 0 1 220px;
      min-width: 160px;
    }
  }

  &-mask {
    margin: 10px 0 0;
    font-size: 12px;
    color: var(--adm-text-3, #64748b);

    span {
      color: var(--adm-text-2, #94a3b8);
    }
  }
}

.admin-page__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 16px;

  @media (max-width: 768px) {
    grid-template-columns: repeat(2, 1fr);
  }
}

.admin-page__stat {
  text-align: center;
  padding: 16px !important;

  strong {
    display: block;
    font-size: 24px;
    font-weight: 700;
    color: var(--adm-text, #f1f5f9);
  }

  span {
    font-size: 12px;
    color: var(--adm-text-3, #64748b);
  }

  &--online strong { color: #34d399; }
}

.admin-page__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;

  input[type='search'] {
    flex: 1;
    min-width: 200px;
    max-width: 360px;
  }
}

.admin-page__check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--adm-text-2, #94a3b8);
  cursor: pointer;

  input { width: auto; }
}

.admin-page__time {
  font-size: 12px;
  color: var(--adm-text-3, #64748b);
  margin-left: auto;
}

.admin-page__table-wrap {
  overflow-x: auto;
  padding: 0 !important;
}

.admin-page__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;

  th, td {
    padding: 12px 14px;
    text-align: left;
    border-bottom: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
    vertical-align: middle;
  }

  th {
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-3, #64748b);
    background: rgba(0, 0, 0, 0.15);
  }

  tr.row-online { background: rgba(52, 211, 153, 0.06); }
  tr.row-banned { background: rgba(248, 113, 113, 0.06); }
  tr.row-selected { background: rgba(99, 102, 241, 0.08); }

  small {
    display: block;
    font-size: 11px;
    color: var(--adm-text-3, #64748b);
    margin-top: 2px;
  }
}

.admin-page__empty {
  text-align: center;
  color: var(--adm-text-3, #64748b);
  padding: 32px !important;
}

.admin-page__pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 12px 14px;
  border-top: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
}

.admin-page__pager-meta {
  font-size: 12px;
  color: var(--adm-text-3, #64748b);
}

.admin-page__pager-size {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--adm-text-3, #64748b);

  select {
    min-width: 64px;
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.12));
    background: var(--adm-input-bg, rgba(0, 0, 0, 0.25));
    color: inherit;
  }
}

.admin-page__pager-nav {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}

.admin-page__pager-ellipsis {
  color: var(--adm-text-3, #64748b);
  padding: 0 2px;
  font-size: 12px;
}

.admin-page__dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: middle;

  &.online {
    background: #34d399;
    box-shadow: 0 0 6px rgba(52, 211, 153, 0.6);
  }

  &.offline { background: #64748b; }
}

.admin-page__action {
  font-weight: 600;
  color: var(--adm-text, #f1f5f9);
}

.admin-page__tag {
  display: inline-block;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;

  &.ok {
    background: rgba(52, 211, 153, 0.12);
    color: #34d399;
  }

  &.banned {
    background: rgba(248, 113, 113, 0.12);
    color: #f87171;
  }

  &.upstream-ready {
    background: rgba(52, 211, 153, 0.12);
    color: #34d399;
  }

  &.upstream-pending {
    background: rgba(251, 191, 36, 0.12);
    color: #fbbf24;
  }
}

.admin-page__col-check {
  width: 36px;
  text-align: center;

  input {
    width: auto;
    cursor: pointer;
  }
}

.admin-page__batch-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(255, 255, 255, 0.2);
}

.admin-page__ops {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  white-space: nowrap;
}

.btn--danger {
  background: rgba(248, 113, 113, 0.15);
  border: 1px solid rgba(248, 113, 113, 0.35);
  color: #f87171;
}

.admin-page__guests {
  margin-top: 16px;

  h3 { font-size: 14px; margin-bottom: 12px; }

  ul {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  li {
    font-size: 13px;
    color: var(--adm-text-2, #94a3b8);

    small {
      margin-left: 8px;
      color: var(--adm-text-3, #64748b);
    }
  }
}

/* 居中弹窗 — Teleport 到 body，避免布局错位 */
.adm-dialog-root {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  animation: adm-dialog-in 0.22s ease;
}

.adm-dialog-overlay {
  position: absolute;
  inset: 0;
  background: rgba(8, 10, 18, 0.62);
  backdrop-filter: blur(6px);
}

.adm-dialog {
  position: relative;
  width: 100%;
  max-width: 440px;
  background: var(--adm-card, #fff);
  border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.1));
  border-radius: 20px;
  box-shadow:
    0 0 0 1px rgba(99, 102, 241, 0.12),
    0 24px 64px rgba(0, 0, 0, 0.45);
  padding: 22px 22px 18px;
  animation: adm-dialog-panel 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.adm-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.adm-dialog__head-text h3 {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--adm-text, #f1f5f9);
  margin: 0;
}

.adm-dialog__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--adm-accent, #6366f1);
  margin-bottom: 4px;
}

.adm-dialog__close {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-input-bg, transparent);
  color: var(--adm-text-2, #94a3b8);
  font-size: 22px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s;

  &:hover {
    color: var(--adm-text);
    border-color: var(--adm-accent);
    background: var(--adm-accent-dim);
  }
}

.adm-dialog__balances {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 16px;
}

.adm-dialog__bal-card {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.12));
  cursor: pointer;
  transition: all 0.2s;

  span {
    display: block;
    font-size: 11px;
    color: var(--adm-text-3, #64748b);
    margin-bottom: 6px;
  }

  strong {
    font-size: 18px;
    font-weight: 700;
    color: var(--adm-gold, #f5c518);
  }

  &.active {
    border-color: rgba(99, 102, 241, 0.5);
    background: var(--adm-accent-dim);
    box-shadow: inset 0 0 0 1px rgba(99, 102, 241, 0.2);
  }
}

.adm-dialog__segment {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 4px;
  border-radius: 12px;
  background: var(--adm-perm-bg);
  border: 1px solid var(--adm-card-border);
  margin-bottom: 16px;
}

.adm-dialog__seg-btn {
  padding: 10px 12px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  color: var(--adm-text-2);
  border: 1px solid transparent;
  background: transparent;
  transition: all 0.2s;

  &.active {
    color: var(--adm-text);
    background: var(--adm-card);
    border-color: var(--adm-card-border);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }

  &.danger.active {
    color: var(--adm-danger, #f87171);
    background: rgba(248, 113, 113, 0.1);
    border-color: rgba(248, 113, 113, 0.25);
  }
}

.adm-dialog__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;

  span {
    font-size: 12px;
    font-weight: 500;
    color: var(--adm-text-2, #94a3b8);
  }

  input {
    width: 100%;
    font-size: 16px;
    font-weight: 600;
  }
}

.adm-dialog__hint {
  margin: -4px 0 12px;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--adm-text-2);
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid rgba(148, 163, 184, 0.2);

  &.warn {
    color: #fbbf24;
    background: rgba(251, 191, 36, 0.08);
    border-color: rgba(251, 191, 36, 0.25);
  }
}

.adm-dialog__preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-radius: 12px;
  margin-bottom: 14px;
  font-size: 13px;
  color: var(--adm-text-2);
  background: rgba(52, 211, 153, 0.08);
  border: 1px solid rgba(52, 211, 153, 0.2);

  strong {
    font-size: 18px;
    color: var(--adm-success, #34d399);
  }

  &.sub {
    background: rgba(248, 113, 113, 0.08);
    border-color: rgba(248, 113, 113, 0.2);

    strong { color: var(--adm-danger, #f87171); }
  }
}

.adm-dialog__foot {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  padding-top: 6px;
  border-top: 1px solid var(--adm-card-border);
  margin-top: 4px;

  .btn {
    min-width: 96px;
    padding: 11px 18px;
  }
}

.adm-dialog-root--wide .adm-dialog {
  max-width: 680px;
}

.adm-dialog--rtp {
  max-width: 680px !important;
  padding: 22px 22px 16px;
}

.adm-rtp-head__meta {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--adm-text-3, #64748b);
  font-weight: 400;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.adm-rtp-head__upstream {
  display: inline-flex;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;

  &.is-ready {
    color: #34d399;
    background: rgba(52, 211, 153, 0.12);
  }

  &.is-sync {
    color: #fbbf24;
    background: rgba(251, 191, 36, 0.12);
  }

  &.is-pending {
    color: #fb923c;
    background: rgba(251, 146, 60, 0.12);
  }
}

.adm-rtp-upstream-warn {
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(251, 191, 36, 0.08);
  border: 1px solid rgba(251, 191, 36, 0.28);
  font-size: 12px;
  line-height: 1.55;
  color: var(--adm-text-2, #94a3b8);

  strong {
    display: block;
    font-size: 13px;
    color: #fbbf24;
    margin-bottom: 6px;
  }

  p {
    margin: 0;

    strong {
      display: inline;
      font-size: inherit;
      color: var(--adm-text, #f1f5f9);
    }
  }
}

.adm-rtp-list--locked {
  opacity: 0.72;
  pointer-events: none;
}

.adm-rtp-member-key.is-disabled {
  opacity: 0.85;
}

.adm-rtp-member-key {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--adm-text-2, #94a3b8);

  span { font-weight: 600; }

  &__row {
    display: flex;
    gap: 8px;
    align-items: center;

    input {
      flex: 1;
      min-width: 0;
      font-size: 13px;
    }
  }

  &__select {
    width: 100%;
    margin-top: 6px;
    font-size: 12px;
  }
}

.adm-rtp-help-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.1));
  color: var(--adm-text-2, #94a3b8);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;

  &:hover {
    border-color: rgba(99, 102, 241, 0.35);
    background: var(--adm-accent-dim, rgba(99, 102, 241, 0.08));
  }

  &__icon {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    background: rgba(99, 102, 241, 0.15);
    color: var(--adm-accent, #6366f1);
  }

  &__chev {
    margin-left: auto;
    font-size: 12px;
    color: var(--adm-accent, #6366f1);
    font-weight: 600;
  }
}

.adm-rtp-help {
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--adm-text-2, #94a3b8);
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.06), rgba(52, 211, 153, 0.04));
  border: 1px solid var(--adm-card-border);

  &__grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;

    .adm-rtp-help__item:first-child {
      grid-column: 1 / -1;
    }

    @media (max-width: 560px) {
      grid-template-columns: 1fr;
    }
  }

  &__item {
    strong {
      display: block;
      font-size: 12px;
      color: var(--adm-text, #f1f5f9);
      margin-bottom: 6px;
    }

    p { margin: 0; }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    em {
      font-style: normal;
      font-weight: 700;
      margin-right: 4px;

      &.tone-high { color: #34d399; }
      &.tone-mid { color: #fbbf24; }
      &.tone-low { color: #fb923c; }
      &.tone-risk { color: #f87171; }
    }
  }
}

.adm-rtp-banner {
  margin-bottom: 14px;
  padding: 11px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.45;

  small {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    opacity: 0.85;
  }

  &--error {
    background: rgba(248, 113, 113, 0.1);
    border: 1px solid rgba(248, 113, 113, 0.28);
    color: #fca5a5;
  }

  &--success {
    background: rgba(52, 211, 153, 0.1);
    border: 1px solid rgba(52, 211, 153, 0.28);
    color: #6ee7b7;
  }
}

.adm-rtp-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 32px 16px;
  color: var(--adm-text-3, #64748b);
  font-size: 13px;

  &__dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin: 0 3px;
    border-radius: 50%;
    background: var(--adm-accent, #6366f1);
    animation: adm-rtp-pulse 1.2s ease-in-out infinite;

    &:nth-child(2) { animation-delay: 0.15s; }
    &:nth-child(3) { animation-delay: 0.3s; }
  }

  p { margin: 4px 0 0; }
}

.adm-rtp-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: min(52vh, 420px);
  overflow-y: auto;
  padding-right: 2px;
  margin-bottom: 4px;

  &::-webkit-scrollbar {
    width: 5px;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(148, 163, 184, 0.35);
    border-radius: 99px;
  }
}

.adm-rtp-row {
  display: grid;
  grid-template-columns: 72px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.1));
  transition: border-color 0.2s, box-shadow 0.2s;

  &:hover {
    border-color: rgba(99, 102, 241, 0.28);
  }

  &--saved {
    border-color: rgba(52, 211, 153, 0.35);
    box-shadow: inset 0 0 0 1px rgba(52, 211, 153, 0.12);
  }

  &--error {
    border-color: rgba(248, 113, 113, 0.35);
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
    gap: 10px;
  }
}

.adm-rtp-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--adm-text, #f1f5f9);
  background: rgba(99, 102, 241, 0.14);
  border: 1px solid rgba(99, 102, 241, 0.22);
}

.adm-rtp-input-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.adm-rtp-input {
  width: 76px;
  height: 38px;
  font-size: 15px;
  font-weight: 700;
  text-align: center;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-input-bg, rgba(0, 0, 0, 0.15));
  color: var(--adm-text, #f1f5f9);
  transition: border-color 0.2s, box-shadow 0.2s;

  &:focus {
    outline: none;
    border-color: rgba(99, 102, 241, 0.5);
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12);
  }

  &--high { border-color: rgba(52, 211, 153, 0.4); }
  &--mid { border-color: rgba(251, 191, 36, 0.4); }
  &--low { border-color: rgba(251, 146, 60, 0.4); }
  &--risk { border-color: rgba(248, 113, 113, 0.4); }
  &--default { border-color: var(--adm-card-border); }
}

.adm-rtp-level {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 999px;

  &--default {
    color: var(--adm-text-3, #64748b);
    background: rgba(148, 163, 184, 0.12);
  }

  &--high {
    color: #34d399;
    background: rgba(52, 211, 153, 0.12);
  }

  &--mid {
    color: #fbbf24;
    background: rgba(251, 191, 36, 0.12);
  }

  &--low {
    color: #fb923c;
    background: rgba(251, 146, 60, 0.12);
  }

  &--risk {
    color: #f87171;
    background: rgba(248, 113, 113, 0.12);
  }
}

.adm-rtp-row__error {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--adm-danger, #f87171);

  &--soft {
    color: var(--adm-text-3, #94a3b8);
  }
}

.adm-rtp-row--soft {
  opacity: 0.92;
}

.adm-rtp-row__ops {
  display: flex;
  gap: 8px;
  flex-shrink: 0;

  @media (max-width: 520px) {
    justify-content: flex-end;
  }
}

.adm-rtp-btn {
  min-width: 58px;
  height: 34px;
  padding: 0 12px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &--get {
    color: var(--adm-accent, #818cf8);
    background: rgba(99, 102, 241, 0.1);
    border: 1px solid rgba(99, 102, 241, 0.28);

    &:hover:not(:disabled) {
      background: rgba(99, 102, 241, 0.18);
      border-color: rgba(99, 102, 241, 0.45);
    }
  }

  &--save {
    color: #34d399;
    background: rgba(52, 211, 153, 0.1);
    border: 1px solid rgba(52, 211, 153, 0.28);

    &:hover:not(:disabled) {
      background: rgba(52, 211, 153, 0.18);
      border-color: rgba(52, 211, 153, 0.45);
    }
  }
}

.adm-rtp-foot {
  align-items: center;

  &__tip {
    margin-right: auto;
    font-size: 11px;
    color: var(--adm-text-3, #64748b);
  }
}

.adm-dialog--batch {
  max-width: 620px !important;
}

.adm-batch-scope {
  margin-bottom: 14px;

  &__label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-2, #94a3b8);
    margin-bottom: 8px;
  }

  &__opts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__opt {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg, rgba(0, 0, 0, 0.1));
    font-size: 13px;
    color: var(--adm-text-2, #94a3b8);
    cursor: pointer;

    input { width: auto; }
  }
}

.adm-batch-rtp-field {
  margin-bottom: 16px;
}

.adm-batch-vendors {
  margin-bottom: 14px;

  &__label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-2, #94a3b8);
    margin-bottom: 8px;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;

    @media (max-width: 560px) {
      grid-template-columns: repeat(2, 1fr);
    }
  }
}

.adm-batch-vendor {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 10px 8px;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.1));
  font-size: 12px;
  color: var(--adm-text, #f1f5f9);
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;

  input {
    width: auto;
    margin-bottom: 4px;
  }

  small {
    font-size: 10px;
    color: var(--adm-text-3, #64748b);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  &.active {
    border-color: rgba(99, 102, 241, 0.45);
    background: rgba(99, 102, 241, 0.1);
  }
}

.adm-batch-result {
  margin-bottom: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.1));
  max-height: 180px;
  overflow-y: auto;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    font-size: 12px;
    color: var(--adm-text-2, #94a3b8);

    strong {
      color: var(--adm-text, #f1f5f9);
      font-size: 13px;
    }
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  li {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    padding: 6px 8px;
    border-radius: 8px;

    strong { color: var(--adm-text, #f1f5f9); }
    span { color: var(--adm-text-3, #64748b); text-align: right; }

    &.ok { background: rgba(52, 211, 153, 0.08); }
    &.skip { background: rgba(251, 191, 36, 0.08); }
    &.fail { background: rgba(248, 113, 113, 0.08); }
  }
}

@keyframes adm-rtp-pulse {
  0%, 80%, 100% { opacity: 0.35; transform: scale(0.85); }
  40% { opacity: 1; transform: scale(1); }
}

@keyframes adm-dialog-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes adm-dialog-panel {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.adm-toast {
  position: fixed;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10050;
  max-width: min(520px, calc(100vw - 32px));
  margin: 0;
  padding: 12px 18px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.45;
  text-align: center;
  color: #ecfdf5;
  background: rgba(6, 78, 59, 0.95);
  border: 1px solid rgba(52, 211, 153, 0.45);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(10px);
  pointer-events: none;

  &--error {
    color: #fef2f2;
    background: rgba(127, 29, 29, 0.95);
    border-color: rgba(248, 113, 113, 0.45);
  }

  &--info {
    color: #eff6ff;
    background: rgba(30, 58, 138, 0.95);
    border-color: rgba(96, 165, 250, 0.45);
  }
}

.adm-toast-enter-active,
.adm-toast-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.adm-toast-enter-from,
.adm-toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-10px);
}

.adm-dialog--confirm {
  width: min(420px, calc(100vw - 32px));
}

.adm-confirm-msg {
  margin: 0;
  padding: 4px 4px 8px;
  font-size: 14px;
  line-height: 1.55;
  color: var(--adm-text-2, #cbd5e1);
  white-space: pre-wrap;
}
</style>
