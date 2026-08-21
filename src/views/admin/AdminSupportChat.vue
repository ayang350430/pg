<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { adminApi } from '@/api/admin'
import { displaySupportMessageAdmin } from '@/utils/supportMessage'

const statusFilter = ref('open')
const sessions = ref([])
const activeId = ref(null)
const messages = ref([])
const draft = ref('')
const loadingList = ref(false)
const loadingChat = ref(false)
const sending = ref(false)
const snapshotOpen = ref(false)
const snapshot = ref(null)
const msgHint = ref('')
const listPoll = ref(null)
const chatPoll = ref(null)
const scroller = ref(null)

const activeSession = computed(() => sessions.value.find((s) => s.id === activeId.value) || null)

function fmtTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return iso
  }
}

async function loadSessions(silent = false) {
  if (!silent) loadingList.value = true
  try {
    const res = await adminApi.supportChat.sessions({ status: statusFilter.value })
    sessions.value = res.data?.items || []
    if (activeId.value && !sessions.value.some((s) => s.id === activeId.value)) {
      // keep active if filtered out of open list — still allow viewing
    }
  } catch (e) {
    msgHint.value = e.message || '加载会话失败'
  } finally {
    if (!silent) loadingList.value = false
  }
}

async function openSession(session) {
  activeId.value = session.id
  messages.value = []
  loadingChat.value = true
  try {
    const res = await adminApi.supportChat.messages(session.id, { afterId: 0 })
    messages.value = res.data?.messages || []
    await nextTick()
    scrollBottom()
  } catch (e) {
    msgHint.value = e.message || '加载消息失败'
  } finally {
    loadingChat.value = false
  }
}

async function pollMessages() {
  if (!activeId.value) return
  const afterId = messages.value.length ? messages.value[messages.value.length - 1].id : 0
  try {
    const res = await adminApi.supportChat.messages(activeId.value, { afterId })
    const incoming = res.data?.messages || []
    if (incoming.length) {
      messages.value = [...messages.value, ...incoming]
      await nextTick()
      scrollBottom()
    }
    if (res.data?.session) {
      const idx = sessions.value.findIndex((s) => s.id === res.data.session.id)
      if (idx >= 0) sessions.value[idx] = { ...sessions.value[idx], ...res.data.session }
    }
  } catch {
    /* ignore poll errors */
  }
}

function scrollBottom() {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}

async function send() {
  const text = draft.value.trim()
  if (!text || !activeId.value || sending.value) return
  sending.value = true
  try {
    const res = await adminApi.supportChat.send(activeId.value, text)
    draft.value = ''
    if (res.data?.message) {
      messages.value = [...messages.value, res.data.message]
      await nextTick()
      scrollBottom()
    }
    await loadSessions(true)
  } catch (e) {
    msgHint.value = e.message || '发送失败'
  } finally {
    sending.value = false
  }
}

async function closeActive() {
  if (!activeId.value) return
  if (!confirm('结束会话后将保存聊天快照，确定吗？')) return
  try {
    const res = await adminApi.supportChat.close(activeId.value)
    msgHint.value = '会话已结束并保存快照'
    if (res.data?.session) {
      const idx = sessions.value.findIndex((s) => s.id === res.data.session.id)
      if (idx >= 0) sessions.value[idx] = res.data.session
    }
    await loadSessions(true)
  } catch (e) {
    msgHint.value = e.message || '结束失败'
  }
}

async function viewSnapshot(session) {
  try {
    const res = await adminApi.supportChat.snapshot(session.id)
    snapshot.value = res.data?.snapshot || null
    snapshotOpen.value = true
  } catch (e) {
    msgHint.value = e.message || '读取快照失败'
  }
}

watch(statusFilter, () => {
  loadSessions()
})

onMounted(() => {
  loadSessions()
  listPoll.value = setInterval(() => loadSessions(true), 8000)
  chatPoll.value = setInterval(pollMessages, 2500)
})

onUnmounted(() => {
  if (listPoll.value) clearInterval(listPoll.value)
  if (chatPoll.value) clearInterval(chatPoll.value)
})
</script>

<template>
  <div class="cs-desk">
    <div class="cs-desk__head">
      <div>
        <h2 class="admin-page__title">在线客服</h2>
        <p class="admin-page__subtitle">接待前台在线咨询；结束后保存快照便于溯源，记录保留 7 天自动清理</p>
      </div>
      <div class="cs-desk__filters">
        <button
          type="button"
          class="btn btn--sm"
          :class="statusFilter === 'open' ? 'btn--primary' : 'btn--ghost'"
          @click="statusFilter = 'open'"
        >
          进行中
        </button>
        <button
          type="button"
          class="btn btn--sm"
          :class="statusFilter === 'closed' ? 'btn--primary' : 'btn--ghost'"
          @click="statusFilter = 'closed'"
        >
          已结束
        </button>
        <button
          type="button"
          class="btn btn--sm"
          :class="statusFilter === 'all' ? 'btn--primary' : 'btn--ghost'"
          @click="statusFilter = 'all'"
        >
          全部
        </button>
        <button class="btn btn--ghost btn--sm" type="button" :disabled="loadingList" @click="loadSessions()">
          刷新
        </button>
      </div>
    </div>

    <p v-if="msgHint" class="admin-page__msg">{{ msgHint }}</p>

    <div class="cs-desk__body card">
      <aside class="cs-desk__list">
        <div v-if="!sessions.length" class="cs-desk__empty">暂无会话</div>
        <button
          v-for="s in sessions"
          :key="s.id"
          type="button"
          class="cs-desk__item"
          :class="{ active: s.id === activeId }"
          @click="openSession(s)"
        >
          <div class="cs-desk__item-top">
            <strong>{{ s.username || `#${s.userId}` }}</strong>
            <span :class="['cs-desk__tag', s.status === 'open' ? 'is-open' : 'is-closed']">
              {{ s.status === 'open' ? '进行中' : '已结束' }}
            </span>
          </div>
          <small>{{ fmtTime(s.lastMessageAt || s.createdAt) }}</small>
          <button
            v-if="s.hasSnapshot || s.status === 'closed'"
            type="button"
            class="cs-desk__snap"
            @click.stop="viewSnapshot(s)"
          >
            查看快照
          </button>
        </button>
      </aside>

      <section class="cs-desk__chat">
        <header v-if="activeSession" class="cs-desk__chat-head">
          <div>
            <strong>{{ activeSession.username }}</strong>
            <small>UID {{ activeSession.userId }}</small>
          </div>
          <div class="cs-desk__chat-actions">
            <button
              v-if="activeSession.hasSnapshot || activeSession.status === 'closed'"
              class="btn btn--ghost btn--sm"
              type="button"
              @click="viewSnapshot(activeSession)"
            >
              快照
            </button>
            <button
              v-if="activeSession.status === 'open'"
              class="btn btn--ghost btn--sm"
              type="button"
              @click="closeActive"
            >
              结束会话
            </button>
          </div>
        </header>
        <div v-else class="cs-desk__empty cs-desk__empty--chat">选择左侧会话开始接待</div>

        <div v-if="activeSession" ref="scroller" class="cs-desk__messages">
          <div v-if="loadingChat" class="cs-desk__empty">加载中…</div>
          <div
            v-for="m in messages"
            :key="m.id"
            class="cs-desk__bubble"
            :class="`is-${m.senderType}`"
          >
            <div class="cs-desk__meta">
              <span>{{ m.senderName || m.senderType }}</span>
              <time>{{ fmtTime(m.createdAt) }}</time>
            </div>
            <p>{{ displaySupportMessageAdmin(m.content) }}</p>
          </div>
        </div>

        <footer v-if="activeSession?.status === 'open'" class="cs-desk__composer">
          <textarea
            v-model="draft"
            rows="2"
            placeholder="输入回复内容，Enter 发送（Shift+Enter 换行）"
            @keydown.enter.exact.prevent="send"
          />
          <button class="btn btn--primary" type="button" :disabled="sending || !draft.trim()" @click="send">
            发送
          </button>
        </footer>
      </section>
    </div>

    <Teleport to="body">
      <div v-if="snapshotOpen" class="cs-snap-root">
        <div class="cs-snap-overlay" @click="snapshotOpen = false" />
        <div class="cs-snap card" role="dialog" aria-modal="true">
          <header>
            <h3>聊天快照</h3>
            <button type="button" class="adm-dialog__close" @click="snapshotOpen = false">×</button>
          </header>
          <p class="cs-snap__info" v-if="snapshot?.session">
            {{ snapshot.session.username }} · 抓取于 {{ fmtTime(snapshot.capturedAt) }}
          </p>
          <div class="cs-snap__list">
            <div
              v-for="m in (snapshot?.messages || [])"
              :key="m.id"
              class="cs-desk__bubble"
              :class="`is-${m.senderType}`"
            >
              <div class="cs-desk__meta">
                <span>{{ m.senderName || m.senderType }}</span>
                <time>{{ fmtTime(m.createdAt) }}</time>
              </div>
              <p>{{ displaySupportMessageAdmin(m.content) }}</p>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.cs-desk {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: calc(100vh - 120px);
}

.cs-desk__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.cs-desk__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cs-desk__body {
  display: grid;
  grid-template-columns: minmax(220px, 280px) 1fr;
  gap: 0;
  padding: 0 !important;
  overflow: hidden;
  min-height: 560px;
  flex: 1;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    min-height: auto;
  }
}

.cs-desk__list {
  border-right: 1px solid var(--adm-card-border);
  overflow: auto;
  max-height: 70vh;
}

.cs-desk__item {
  width: 100%;
  text-align: left;
  border: 0;
  border-bottom: 1px solid var(--adm-card-border);
  background: transparent;
  color: inherit;
  padding: 12px 14px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;

  &:hover { background: rgba(99, 102, 241, 0.06); }
  &.active { background: rgba(99, 102, 241, 0.12); }

  strong { font-size: 13px; }
  small { color: var(--adm-text-3); font-size: 11px; }
}

.cs-desk__item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cs-desk__tag {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  &.is-open { background: rgba(52, 211, 153, 0.15); color: #34d399; }
  &.is-closed { background: rgba(148, 163, 184, 0.15); color: #94a3b8; }
}

.cs-desk__snap {
  align-self: flex-start;
  margin-top: 4px;
  border: 0;
  background: transparent;
  color: var(--adm-link-color, #818cf8);
  font-size: 11px;
  cursor: pointer;
  padding: 0;
}

.cs-desk__chat {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 520px;
}

.cs-desk__chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--adm-card-border);

  strong { display: block; font-size: 14px; }
  small { color: var(--adm-text-3); font-size: 11px; }
}

.cs-desk__chat-actions {
  display: flex;
  gap: 8px;
}

.cs-desk__messages {
  flex: 1;
  overflow: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 52vh;
}

.cs-desk__bubble {
  max-width: 78%;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(148, 163, 184, 0.12);

  p { margin: 0; font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }

  &.is-user { align-self: flex-start; background: rgba(99, 102, 241, 0.14); }
  &.is-agent { align-self: flex-end; background: rgba(52, 211, 153, 0.14); }
  &.is-system {
    align-self: center;
    background: transparent;
    color: var(--adm-text-3);
    font-size: 12px;
    max-width: 90%;
    text-align: center;
  }
}

.cs-desk__meta {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 10px;
  color: var(--adm-text-3);
  margin-bottom: 4px;
}

.cs-desk__composer {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--adm-card-border);

  textarea {
    resize: none;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-input-bg, transparent);
    color: inherit;
    padding: 10px 12px;
    font: inherit;
  }
}

.cs-desk__empty {
  padding: 24px;
  text-align: center;
  color: var(--adm-text-3);
  font-size: 13px;

  &--chat { flex: 1; display: grid; place-items: center; }
}

.cs-snap-root {
  position: fixed;
  inset: 0;
  z-index: 10040;
  display: grid;
  place-items: center;
}

.cs-snap-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
}

.cs-snap {
  position: relative;
  z-index: 1;
  width: min(560px, calc(100vw - 24px));
  max-height: min(80vh, 720px);
  display: flex;
  flex-direction: column;
  padding: 0 !important;
  overflow: hidden;

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    border-bottom: 1px solid var(--adm-card-border);
    h3 { margin: 0; font-size: 15px; }
  }
}

.cs-snap__info {
  margin: 0;
  padding: 8px 16px;
  font-size: 12px;
  color: var(--adm-text-3);
}

.cs-snap__list {
  overflow: auto;
  padding: 12px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.adm-dialog__close {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--adm-card-border);
  background: transparent;
  color: inherit;
  font-size: 20px;
  cursor: pointer;
}
</style>
