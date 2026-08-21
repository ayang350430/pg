<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { adminApi } from '@/api/admin'
import { formatAdminTime } from '@/utils/datetime'

const levels = [
  { id: '', label: '全部' },
  { id: 'info', label: '信息' },
  { id: 'warn', label: '警告' },
  { id: 'error', label: '错误' },
  { id: 'debug', label: '调试' },
]

const items = ref([])
const total = ref(0)
const level = ref('')
const query = ref('')
const loading = ref(false)
const auto = ref(true)
const msg = ref('')
let timer = null

const emptyText = computed(() => (loading.value ? '加载中…' : '暂无日志'))

function levelClass(lv) {
  if (lv === 'error') return 'adm-log--error'
  if (lv === 'warn') return 'adm-log--warn'
  if (lv === 'debug') return 'adm-log--debug'
  return 'adm-log--info'
}

async function load() {
  loading.value = true
  try {
    const res = await adminApi.logs.list({
      level: level.value || undefined,
      q: query.value.trim() || undefined,
      limit: 400,
    })
    items.value = res.data.items || []
    total.value = Number(res.data.total) || items.value.length
  } catch (e) {
    msg.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function applyLevel(next) {
  level.value = next
  load()
}

function onSearch() {
  load()
}

function toggleAuto() {
  auto.value = !auto.value
}

async function clearLogs() {
  if (!confirm('清空当前内存日志？文件里的历史不会删除。')) return
  await adminApi.logs.clear()
  items.value = []
  total.value = 0
  msg.value = '内存日志已清空'
}

onMounted(() => {
  load()
  timer = setInterval(() => {
    if (auto.value) load()
  }, 3000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="admin-page admin-page--logs">
    <p class="admin-page__subtitle">
      服务端 console 输出（log / info / warn / error）。仅管理员可见，约保留最近 4000 条。
    </p>

    <div class="admin-page__toolbar card">
      <div class="admin-page__filters">
        <span class="admin-page__badge">{{ total }} 条</span>
        <button
          v-for="item in levels"
          :key="item.id"
          type="button"
          class="btn btn--ghost btn--sm"
          :class="{ active: level === item.id }"
          @click="applyLevel(item.id)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="admin-page__search">
        <input v-model="query" placeholder="搜索内容，如 globalpay" @keyup.enter="onSearch" />
        <button type="button" class="btn btn--primary btn--sm" @click="onSearch">搜索</button>
        <button type="button" class="btn btn--ghost btn--sm" @click="toggleAuto">
          {{ auto ? '暂停刷新' : '继续刷新' }}
        </button>
        <button type="button" class="btn btn--danger btn--sm" @click="clearLogs">清空</button>
      </div>
    </div>

    <div class="adm-log card">
      <div v-if="!items.length" class="admin-page__empty">{{ emptyText }}</div>
      <pre
        v-for="row in items"
        :key="row.id"
        class="adm-log__line"
        :class="levelClass(row.level)"
      ><span class="adm-log__time">{{ formatAdminTime(row.time) }}</span><span class="adm-log__lv">{{ row.level }}</span><span class="adm-log__msg">{{ row.message }}</span></pre>
    </div>
    <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page--logs {
  max-width: none;
}

.adm-log.card,
.adm-log {
  max-height: calc(100vh - 220px);
  overflow: auto;
  padding: 10px 12px;
  background: #0d1117 !important;
  border-color: #21262d !important;
  color: #c9d1d9 !important;
  box-shadow: 0 10px 36px rgba(0, 0, 0, 0.35) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.45;

  :deep(.admin-page__empty) {
    color: #8b949e !important;
  }

  &__line {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    display: grid;
    grid-template-columns: 168px 52px 1fr;
    gap: 10px;
    padding: 2px 0;
  }

  &__time {
    color: #6e7681;
  }

  &__lv {
    text-transform: uppercase;
    font-weight: 700;
  }

  &--info .adm-log__lv { color: #79c0ff; }
  &--info .adm-log__msg { color: #c9d1d9; }
  &--warn .adm-log__lv,
  &--warn .adm-log__msg { color: #d29922; }
  &--error .adm-log__lv,
  &--error .adm-log__msg { color: #f85149; }
  &--debug .adm-log__lv,
  &--debug .adm-log__msg { color: #8b949e; }
}

.admin-page__search {
  flex-wrap: wrap;
  input {
    min-width: 200px;
  }
}
</style>
