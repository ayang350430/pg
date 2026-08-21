<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { adminApi } from '@/api/admin'
import { emptyI18nMap, normalizeI18nForm } from '@/composables/useActivityI18n'
import { resolveAdminLanguages } from '@/admin/localeCatalog'

const form = ref({
  enabled: true,
  link: '/events',
  textI18n: emptyI18nMap(),
  hotActivityI18n: emptyI18nMap(),
})
const languages = ref([])
const defaultLocale = ref('pt-BR')
const activeLocale = ref('pt-BR')
const msg = ref('')

const enabledLanguages = computed(() =>
  languages.value.filter((lang) => lang.enabled !== false),
)

watch(activeLocale, () => {
  msg.value = ''
})

async function loadLocales() {
  const res = await adminApi.locales.get()
  languages.value = resolveAdminLanguages(res.data)
  defaultLocale.value = res.data.defaultLocale || 'pt-BR'
  const enabled = enabledLanguages.value
  if (enabled.length && !enabled.some((l) => l.code === activeLocale.value)) {
    activeLocale.value = enabled[0].code
  }
}

async function load() {
  const res = await adminApi.homeAnnouncement.get()
  form.value = {
    enabled: res.data.enabled !== false,
    link: res.data.link || '/events',
    textI18n: normalizeI18nForm(res.data.textI18n),
    hotActivityI18n: normalizeI18nForm(res.data.hotActivityI18n),
  }
}

async function save() {
  msg.value = ''
  await adminApi.homeAnnouncement.save({
    enabled: form.value.enabled,
    link: form.value.link.trim() || '/events',
    textI18n: form.value.textI18n,
    hotActivityI18n: form.value.hotActivityI18n,
  })
  msg.value = '首页公告已保存'
  await load()
}

onMounted(async () => {
  await loadLocales()
  await load()
})
</script>

<template>
  <div class="admin-page">
    <p class="admin-page__subtitle">配置首页 Banner 下方的滚动公告条，支持多语言</p>

    <div class="admin-page__form card">
      <div class="admin-page__locale-tabs">
        <button
          v-for="lang in enabledLanguages"
          :key="lang.code"
          type="button"
          class="admin-page__locale-tab"
          :class="{ 'admin-page__locale-tab--active': activeLocale === lang.code }"
          @click="activeLocale = lang.code"
        >
          {{ lang.label || lang.code }}
        </button>
      </div>

      <div class="admin-page__grid">
        <label class="full">
          滚动公告（{{ activeLocale }}）
          <textarea
            v-model="form.textI18n[activeLocale]"
            rows="3"
            placeholder="例如：专员: @ttylzs, 七月好运从6C开始!"
          />
        </label>
        <label class="full">
          右侧按钮文字（{{ activeLocale }}）
          <input
            v-model="form.hotActivityI18n[activeLocale]"
            type="text"
            placeholder="例如：🔥热门活动"
          />
        </label>
        <label class="full">
          按钮跳转链接
          <input v-model="form.link" type="text" placeholder="/events" />
        </label>
        <label class="admin-page__switch-row full">
          <span>启用首页公告条</span>
          <label class="admin-page__switch">
            <input v-model="form.enabled" type="checkbox" />
            <span>{{ form.enabled ? '已开启' : '已关闭' }}</span>
          </label>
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

.admin-page__locale-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.admin-page__locale-tab {
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg);
  color: var(--adm-text-2);
  font-size: 13px;
  cursor: pointer;

  &--active {
    border-color: var(--adm-accent, #6366f1);
    color: var(--adm-text, #f1f5f9);
    background: rgba(99, 102, 241, 0.15);
  }
}

textarea {
  min-height: 72px;
  resize: vertical;
}
</style>
