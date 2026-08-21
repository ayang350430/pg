<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { adminApi } from '@/api/admin'
import { useAdminTheme } from '@/composables/useAdminTheme'
import {
  emptyI18nMap,
  normalizeI18nForm,
  pickI18nText,
  listConfiguredLocales,
  primaryConfiguredLocale,
} from '@/composables/useActivityI18n'
import { bannerImageUrl } from '@/utils/media'
import { resolveAdminLanguages } from '@/admin/localeCatalog'

const { shellClass } = useAdminTheme()

const list = ref([])
const languages = ref([])
const defaultLocale = ref('pt-BR')
const activeLocale = ref('pt-BR')
const form = ref({
  id: '',
  image: '',
  linkPath: '',
  category: 'promo',
  titleI18n: emptyI18nMap(),
  stubI18n: emptyI18nMap(),
  contentI18n: emptyI18nMap(),
})
const editing = ref(null)
const msg = ref('')
const preview = ref(null)
const copyTip = ref('')
const uploading = ref(false)
const fileInput = ref(null)

const previewUrl = computed(() => {
  const url = form.value.image
  if (!url) return ''
  return bannerImageUrl(url)
})

const enabledLanguages = computed(() =>
  languages.value.filter((lang) => lang.enabled !== false),
)

function activityPath(item) {
  const custom = String(item?.linkPath || '').trim()
  if (custom) return custom
  return `/events/${item.id}`
}

function activityUrl(item) {
  const path = activityPath(item)
  if (/^https?:\/\//i.test(path)) return path
  return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
}

function defaultPathHint(id) {
  return `/events/${id || 'ID'}`
}

function localeLabel(code) {
  return enabledLanguages.value.find((lang) => lang.code === code)?.label || code
}

function itemConfiguredLocales(item) {
  return listConfiguredLocales(item)
}

function itemPrimaryLocale(item) {
  return primaryConfiguredLocale(item, defaultLocale.value)
}

function displayTitleForItem(item) {
  const loc = itemPrimaryLocale(item)
  return pickI18nText(item.titleI18n, loc, item.title || '') || '未命名'
}

function displayStubForItem(item) {
  const loc = itemPrimaryLocale(item)
  return pickI18nText(item.stubI18n, loc, item.stub || '')
}

function displayTitle(item) {
  return displayTitleForItem(item)
}

function displayStub(item) {
  return displayStubForItem(item)
}

function openPreview(item) {
  preview.value = item
}

function closePreview() {
  preview.value = null
}

async function copyPath(item) {
  const url = activityUrl(item)
  try {
    await navigator.clipboard.writeText(url)
    copyTip.value = url
    setTimeout(() => { copyTip.value = '' }, 2000)
  } catch {
    copyTip.value = '复制失败'
    setTimeout(() => { copyTip.value = '' }, 2000)
  }
}

function openFrontend(item) {
  window.open(activityUrl(item), '_blank', 'noopener,noreferrer')
}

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
  const res = await adminApi.activities.list()
  list.value = res.data
}

function edit(item) {
  const loc = itemPrimaryLocale(item)
  activeLocale.value = enabledLanguages.value.some((l) => l.code === loc)
    ? loc
    : defaultLocale.value
  editing.value = item.id
  form.value = {
    id: item.id,
    image: item.image || '',
    linkPath: item.linkPath || '',
    category: item.category || 'promo',
    titleI18n: normalizeI18nForm(item.titleI18n),
    stubI18n: normalizeI18nForm(item.stubI18n),
    contentI18n: normalizeI18nForm(item.contentI18n),
  }
  msg.value = ''
  nextTick(() => {
    document.querySelector('.act-form-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

function resetForm() {
  editing.value = null
  form.value = {
    id: '',
    image: '',
    linkPath: '',
  category: 'promo',
    titleI18n: emptyI18nMap(),
    stubI18n: emptyI18nMap(),
    contentI18n: emptyI18nMap(),
  }
  msg.value = ''
}

async function save() {
  if (editing.value) {
    await adminApi.activities.update(editing.value, form.value)
    msg.value = '已更新'
  } else {
    await adminApi.activities.create(form.value)
    msg.value = '已添加'
  }
  resetForm()
  await load()
}

async function remove(id) {
  if (!confirm('确定删除？')) return
  await adminApi.activities.remove(id)
  await load()
}

function pickFile() {
  fileInput.value?.click()
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

async function onFileChange(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    msg.value = '请选择图片文件'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    msg.value = '图片不能超过 5MB'
    return
  }
  uploading.value = true
  msg.value = ''
  try {
    const dataUrl = await readFileAsDataUrl(file)
    const res = await adminApi.activities.upload(dataUrl)
    form.value.image = res.data.url
    msg.value = '封面已上传'
  } catch (err) {
    msg.value = err.message || '上传失败'
  } finally {
    uploading.value = false
  }
}

const formPathPreview = computed(() => {
  const custom = String(form.value.linkPath || '').trim()
  if (custom) return custom
  if (form.value.id) return defaultPathHint(form.value.id)
  return defaultPathHint('')
})

onMounted(async () => {
  await loadLocales()
  await load()
})
</script>

<template>
  <div class="admin-page">
    <h2>活动管理</h2>
    <div class="admin-page__form card act-form-anchor">
      <h3>{{ editing ? '编辑' : '新增' }}活动</h3>

      <div class="act-locale-tabs">
        <button
          v-for="lang in enabledLanguages"
          :key="lang.code"
          type="button"
          class="act-locale-tabs__btn"
          :class="{ active: activeLocale === lang.code }"
          @click="activeLocale = lang.code"
        >
          {{ lang.label }}
          <span class="act-locale-tabs__code">{{ lang.code }}</span>
        </button>
      </div>
      <p class="act-locale-hint">每条活动显示其已配置语言；点击「编辑」会自动选中对应语言并填入表单</p>

      <div class="admin-page__grid">
        <label>ID<input v-model="form.id" :disabled="!!editing" type="number" /></label>
        <label class="full">
          封面图 URL
          <input v-model="form.image" placeholder="/uploads/activities/xxx.jpg 或 https://..." />
        </label>
      </div>

      <div class="act-upload">
        <input ref="fileInput" type="file" accept="image/*" class="act-upload__input" @change="onFileChange" />
        <button class="btn btn--ghost btn--sm" type="button" :disabled="uploading" @click="pickFile">
          {{ uploading ? '上传中…' : '上传封面图' }}
        </button>
        <span class="act-upload__hint">保存到 /uploads/activities/，或填写图床链接</span>
      </div>

      <div v-if="previewUrl" class="act-cover-preview card">
        <span class="act-cover-preview__label">封面预览</span>
        <img :src="previewUrl" alt="" class="act-cover-preview__img" />
      </div>

      <div class="admin-page__grid">
        <label class="full">
          标题 ({{ activeLocale }})
          <input v-model="form.titleI18n[activeLocale]" :placeholder="`请输入 ${activeLocale} 标题`" />
        </label>
        <label class="full">
          副标题 ({{ activeLocale }})
          <input v-model="form.stubI18n[activeLocale]" :placeholder="`请输入 ${activeLocale} 副标题`" />
        </label>
        <label class="full">
          前台跳转路径
          <input v-model="form.linkPath" :placeholder="defaultPathHint(form.id || 'ID')" />
          <small class="act-path-hint">留空默认 {{ defaultPathHint(form.id || 'ID') }}，可填站内路径或完整 URL</small>
        </label>
        <label>
          活动分类
          <select v-model="form.category">
            <option value="promo">全部优惠</option>
            <option value="agent">代理活动</option>
          </select>
        </label>
        <label class="full">
          内容 HTML ({{ activeLocale }})
          <textarea v-model="form.contentI18n[activeLocale]" rows="6" :placeholder="`请输入 ${activeLocale} 活动内容`" />
        </label>
      </div>
      <p v-if="form.image || form.id" class="act-form-preview">
        当前跳转：<code>{{ formPathPreview }}</code>
      </p>
      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="save">保存</button>
        <button v-if="editing" class="btn btn--ghost" type="button" @click="resetForm">取消</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>

    <div class="admin-page__list">
      <div v-for="item in list" :key="item.id" class="admin-page__item card">
        <button
          v-if="item.image"
          type="button"
          class="admin-page__thumb-btn"
          title="点击预览封面"
          @click="openPreview(item)"
        >
          <img :src="bannerImageUrl(item.image)" alt="" class="admin-page__thumb" />
        </button>
        <div class="act-item-body">
          <div class="act-item-locale">
            <span class="act-item-locale__label">配置语言</span>
            <span
              v-for="code in itemConfiguredLocales(item)"
              :key="code"
              class="act-item-locale__tag"
              :class="{ 'act-item-locale__tag--primary': code === itemPrimaryLocale(item) }"
            >
              {{ localeLabel(code) }} ({{ code }})
            </span>
            <span v-if="!itemConfiguredLocales(item).length" class="act-item-locale__tag act-item-locale__tag--empty">
              未配置
            </span>
          </div>
          <strong>#{{ item.id }} {{ displayTitleForItem(item) }}</strong>
          <p v-if="displayStubForItem(item)" class="act-item-stub">{{ displayStubForItem(item) }}</p>
          <p v-else class="act-item-stub act-item-stub--empty">{{ itemPrimaryLocale(item) }} 副标题未填写</p>
          <div class="act-item-path">
            <span class="act-item-path__label">前台路径</span>
            <code>{{ activityPath(item) }}</code>
            <div class="act-item-path__actions">
              <button class="admin-page__link" type="button" @click="copyPath(item)">复制链接</button>
              <button class="admin-page__link" type="button" @click="openFrontend(item)">打开前台</button>
            </div>
          </div>
        </div>
        <div class="admin-page__item-actions">
          <button class="btn btn--ghost btn--sm" type="button" @click="edit(item)">编辑</button>
          <button class="btn btn--ghost btn--sm" type="button" @click="remove(item.id)">删除</button>
        </div>
      </div>
    </div>

    <p v-if="copyTip" class="act-copy-tip">{{ copyTip === '复制失败' ? copyTip : '已复制：' + copyTip }}</p>

    <Teleport to="body">
      <div
        v-if="preview"
        class="act-preview-root admin-shell"
        :class="shellClass"
        @keydown.esc="closePreview"
      >
        <div class="act-preview-overlay" @click="closePreview" />
        <div class="act-preview" role="dialog" aria-modal="true">
          <header class="act-preview__head">
            <div>
              <span class="act-preview__eyebrow">封面预览</span>
              <h3>#{{ preview.id }} {{ displayTitle(preview) }}</h3>
            </div>
            <button type="button" class="act-preview__close" aria-label="关闭" @click="closePreview">×</button>
          </header>
          <div class="act-preview__img-wrap">
            <img :src="bannerImageUrl(preview.image)" :alt="displayTitle(preview)" class="act-preview__img" />
          </div>
          <div class="act-preview__path">
            <span>前台跳转</span>
            <code>{{ activityUrl(preview) }}</code>
          </div>
          <footer class="act-preview__foot">
            <button class="btn btn--ghost" type="button" @click="copyPath(preview)">复制链接</button>
            <button class="btn btn--primary" type="button" @click="openFrontend(preview)">打开前台页面</button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.act-locale-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
    background: var(--adm-perm-bg, rgba(0, 0, 0, 0.15));
    color: var(--adm-text-2, #94a3b8);
    font-size: 13px;
    cursor: pointer;
    transition: all 0.2s;

    &.active {
      border-color: rgba(99, 102, 241, 0.45);
      background: var(--adm-accent-dim, rgba(99, 102, 241, 0.18));
      color: var(--adm-text, #f1f5f9);
    }
  }

  &__code {
    font-size: 11px;
    opacity: 0.75;
    font-family: 'SF Mono', 'Consolas', monospace;
  }
}

.act-locale-hint {
  margin: 0 0 16px;
  font-size: 12px;
  color: var(--adm-text-3, #64748b);
}

.act-upload {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 4px 0 16px;

  &__input {
    display: none;
  }

  &__hint {
    font-size: 12px;
    color: var(--adm-text-3, #64748b);
  }
}

.act-cover-preview {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
  padding: 12px 14px !important;
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.15)) !important;
  box-shadow: none !important;

  &__label {
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-3, #64748b);
    flex-shrink: 0;
  }

  &__img {
    max-width: 320px;
    max-height: 120px;
    object-fit: cover;
    border-radius: 8px;
  }
}

.act-item-stub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--adm-text-2, #94a3b8);

  &--empty {
    color: var(--adm-text-3, #64748b);
    font-style: italic;
  }
}

.act-item-locale {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;

  &__label {
    font-size: 11px;
    font-weight: 600;
    color: var(--adm-text-3, #64748b);
    letter-spacing: 0.04em;
  }

  &__tag {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 6px;
    color: var(--adm-text-2, #94a3b8);
    background: var(--adm-table-head-bg, rgba(0, 0, 0, 0.2));
    border: 1px solid transparent;

    &--primary {
      color: #c4b5fd;
      border-color: rgba(139, 92, 246, 0.35);
      background: rgba(139, 92, 246, 0.12);
    }

    &--empty {
      font-style: italic;
      opacity: 0.8;
    }
  }
}

.admin-page__thumb-btn {
  padding: 0;
  border: none;
  background: none;
  cursor: zoom-in;
  flex-shrink: 0;
  border-radius: 10px;
  transition: transform 0.2s, box-shadow 0.2s;

  &:hover {
    transform: scale(1.03);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  }

  &:focus-visible {
    outline: 2px solid rgba(99, 102, 241, 0.6);
    outline-offset: 2px;
  }
}

.act-item-body {
  flex: 1;
  min-width: 0;
}

.act-item-path {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;

  &__label {
    font-size: 11px;
    font-weight: 600;
    color: var(--adm-text-3, #64748b);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  code {
    margin-top: 0 !important;
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--adm-table-head-bg, rgba(0, 0, 0, 0.2));
  }

  &__actions {
    display: flex;
    gap: 12px;
  }
}

.act-path-hint {
  font-size: 11px;
  color: var(--adm-text-3, #64748b);
  font-weight: 400;
}

.act-form-preview {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--adm-text-2, #94a3b8);

  code {
    margin-left: 6px;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--adm-table-head-bg, rgba(0, 0, 0, 0.2));
    font-family: 'SF Mono', 'Consolas', monospace;
    font-size: 12px;
  }
}

.act-copy-tip {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10001;
  padding: 10px 16px;
  font-size: 13px;
  color: #fff;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  max-width: min(90vw, 520px);
  word-break: break-all;
}

.act-preview-root {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.act-preview-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(4px);
}

.act-preview {
  position: relative;
  z-index: 1;
  width: min(720px, 100%);
  max-height: min(90vh, 860px);
  display: flex;
  flex-direction: column;
  background: var(--adm-card, #1e293b);
  border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.1));
  border-radius: 16px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.act-preview__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 20px 12px;
  border-bottom: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));

  h3 {
    margin: 4px 0 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--adm-text, #f1f5f9);
  }
}

.act-preview__eyebrow {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--adm-text-3, #64748b);
}

.act-preview__close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--adm-text-2, #94a3b8);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--adm-text, #f1f5f9);
  }
}

.act-preview__img-wrap {
  padding: 16px 20px;
  overflow: auto;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.2);
}

.act-preview__img {
  max-width: 100%;
  max-height: 52vh;
  object-fit: contain;
  border-radius: 10px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
}

.act-preview__path {
  padding: 12px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--adm-text-2, #94a3b8);
  border-top: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));

  code {
    font-size: 12px;
    word-break: break-all;
    color: var(--adm-code-color, #a5b4fc);
    font-family: 'SF Mono', 'Consolas', monospace;
  }
}

.act-preview__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px 18px;
  border-top: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
}
</style>
