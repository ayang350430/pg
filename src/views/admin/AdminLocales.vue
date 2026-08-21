<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '@/api/admin'

const form = ref({
  defaultLocale: 'pt-BR',
  enabled: { 'pt-BR': true, 'zh-CN': true, 'en-US': true },
})
const languages = ref([])
const msg = ref('')

const enabledCount = computed(() =>
  Object.values(form.value.enabled).filter(Boolean).length,
)

async function load() {
  const res = await adminApi.locales.get()
  form.value.defaultLocale = res.data.defaultLocale
  form.value.enabled = { ...res.data.enabled }
  languages.value = res.data.languages || []
}

function onEnabledChange(code) {
  if (!form.value.enabled[code] && form.value.defaultLocale === code) {
    const next = languages.value.find((l) => form.value.enabled[l.code])
    if (next) form.value.defaultLocale = next.code
  }
}

async function save() {
  if (enabledCount.value === 0) {
    alert('至少保留一种语言')
    return
  }
  if (!form.value.enabled[form.value.defaultLocale]) {
    alert('默认语言必须是已启用的语言')
    return
  }
  await adminApi.locales.save({
    defaultLocale: form.value.defaultLocale,
    enabled: form.value.enabled,
  })
  msg.value = '多语言设置已保存。请让前台 Ctrl+Shift+R 强刷一次（PWA 会缓存旧页面）'
  await load()
}

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <p class="admin-page__subtitle">控制前台可选语言。巴西葡萄牙语代码为 pt-BR，关闭后用户将无法切换到该语言</p>

    <div class="admin-page__form card">
      <h3>语言开关</h3>
      <div class="admin-page__locale-list">
        <div v-for="lang in languages" :key="lang.code" class="admin-page__locale-row">
          <div class="admin-page__locale-info">
            <strong>{{ lang.label }}</strong>
            <span class="text-muted">{{ lang.code }}</span>
          </div>
          <label class="admin-page__switch">
            <input
              v-model="form.enabled[lang.code]"
              type="checkbox"
              @change="onEnabledChange(lang.code)"
            />
            <span>{{ form.enabled[lang.code] ? '已开启' : '已关闭' }}</span>
          </label>
        </div>
      </div>
    </div>

    <div class="admin-page__form card">
      <h3>默认语言</h3>
      <p class="text-muted admin-page__hint">新用户首次访问或未保存语言偏好时使用</p>
      <div class="admin-page__locale-defaults">
        <label
          v-for="lang in languages.filter((l) => form.enabled[l.code])"
          :key="lang.code"
          class="admin-page__locale-radio"
          :class="{ active: form.defaultLocale === lang.code }"
        >
          <input v-model="form.defaultLocale" type="radio" :value="lang.code" />
          {{ lang.label }}
        </label>
      </div>
      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="save">保存设置</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page__locale-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.admin-page__locale-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.15));
}

.admin-page__locale-info {
  display: flex;
  flex-direction: column;
  gap: 4px;

  strong {
    font-size: 15px;
    color: var(--adm-text, #f1f5f9);
  }

  span { font-size: 12px; }
}

.admin-page__hint {
  font-size: 12px;
  margin: -4px 0 14px;
}

.admin-page__locale-defaults {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.admin-page__locale-radio {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.15));
  color: var(--adm-text-2, #94a3b8);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;

  input { width: auto; }

  &.active {
    border-color: rgba(99, 102, 241, 0.45);
    background: var(--adm-accent-dim, rgba(99, 102, 241, 0.18));
    color: var(--adm-text, #f1f5f9);
  }
}
</style>
