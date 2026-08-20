<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { adminApi } from '@/api/admin'

const form = ref({
  enabled: true,
  telegram: 'pgbaxi_support',
  onlineChatEnabled: true,
})
const previewUrl = ref('')
const msg = ref('')
const saving = ref(false)
const dirty = ref(false)
let ready = false

const displayTelegram = computed(() => {
  const t = form.value.telegram.trim()
  if (!t) return '—'
  if (t.startsWith('http')) return t
  return t.startsWith('@') ? t : `@${t.replace(/^@/, '')}`
})

async function load() {
  const res = await adminApi.support.get()
  ready = false
  form.value.enabled = res.data.enabled === true
  form.value.telegram = res.data.telegram || ''
  form.value.onlineChatEnabled = res.data.onlineChatEnabled !== false
  previewUrl.value = res.data.telegramUrl || ''
  dirty.value = false
  ready = true
}

async function save() {
  if (form.value.enabled && !form.value.telegram.trim()) {
    alert('启用 Telegram 时请填写飞机号或链接')
    return
  }
  saving.value = true
  msg.value = ''
  try {
    const res = await adminApi.support.save({
      enabled: form.value.enabled === true,
      telegram: form.value.telegram.trim(),
      onlineChatEnabled: form.value.onlineChatEnabled === true,
    })
    previewUrl.value = res.data.telegramUrl || ''
    dirty.value = false
    const tg = res.data.enabled === true ? '开' : '关'
    const online = res.data.onlineChatEnabled === true ? '开' : '关'
    msg.value = `已保存并生效：Telegram ${tg} / 在线客服 ${online}`
    await load()
  } catch (e) {
    alert(e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

function testOpen() {
  if (!form.value.enabled) {
    alert('Telegram 入口已关闭，请先开启并保存')
    return
  }
  if (!previewUrl.value) {
    alert('请先保存有效 Telegram 配置')
    return
  }
  window.open(previewUrl.value, '_blank', 'noopener,noreferrer')
}

watch(
  () => [form.value.enabled, form.value.onlineChatEnabled],
  async () => {
    if (!ready || saving.value) return
    dirty.value = true
    await save()
  },
)

watch(
  () => form.value.telegram,
  () => {
    if (!ready) return
    dirty.value = true
  },
)

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <p class="admin-page__subtitle">
      配置前台客服入口：Telegram（飞机）与站内在线客服可同时开启。开关会立即保存生效。
    </p>

    <div class="admin-page__form card">
      <h3>Telegram 客服</h3>
      <div class="admin-page__grid">
        <label class="full">
          飞机号 / 链接
          <input
            v-model="form.telegram"
            type="text"
            placeholder="@pgbaxi_support 或 https://t.me/pgbaxi_support"
          />
        </label>
        <p class="admin-page__hint full">
          支持填写：<code>@用户名</code>、<code>pgbaxi_support</code>、<code>https://t.me/xxx</code>
        </p>
        <label class="admin-page__switch-row full">
          <span>启用 Telegram 入口</span>
          <label class="admin-page__switch">
            <input v-model="form.enabled" type="checkbox" :disabled="saving" />
            <span>{{ form.enabled ? '已开启' : '已关闭' }}</span>
          </label>
        </label>
      </div>

      <div v-if="previewUrl" class="admin-page__preview card">
        <span class="text-muted">预览链接</span>
        <a :href="previewUrl" target="_blank" rel="noopener">{{ previewUrl }}</a>
        <span class="text-muted">显示为 {{ displayTelegram }}</span>
      </div>

      <h3 class="admin-page__section-title">在线客服</h3>
      <div class="admin-page__grid">
        <label class="admin-page__switch-row full">
          <span>启用站内在线客服（需登录，对话可后台溯源）</span>
          <label class="admin-page__switch">
            <input v-model="form.onlineChatEnabled" type="checkbox" :disabled="saving" />
            <span>{{ form.onlineChatEnabled ? '已开启' : '已关闭' }}</span>
          </label>
        </label>
        <p class="admin-page__hint full">
          客服账号请在「账号权限」中创建角色为「客服」的后台账号，仅可进入「在线客服」工作台。
        </p>
      </div>

      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : dirty ? '保存设置（有未保存修改）' : '保存设置' }}
        </button>
        <button class="btn btn--ghost" type="button" @click="testOpen">测试打开 Telegram</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page__hint {
  font-size: 12px;
  color: var(--adm-text-3, #64748b);
  margin: -8px 0 4px;

  code {
    font-size: 11px;
    color: var(--adm-code-color);
  }
}

.admin-page__section-title {
  margin: 20px 0 12px;
  font-size: 15px;
}

.admin-page__preview {
  margin: 16px 0;
  padding: 14px 16px !important;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;

  a {
    color: var(--adm-link-color, #818cf8);
    word-break: break-all;

    &:hover { text-decoration: underline; }
  }
}
</style>
