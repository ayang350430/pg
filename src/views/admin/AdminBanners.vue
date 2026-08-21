<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { adminApi } from '@/api/admin'
import { bannerImageUrl } from '@/utils/media'
import { emptyI18nMap, normalizeI18nForm, pickI18nText, listConfiguredBannerLocales, hasI18nLocale } from '@/composables/useActivityI18n'
import { resolveAdminLanguages } from '@/admin/localeCatalog'

const list = ref([])
const languages = ref([])
const defaultLocale = ref('pt-BR')
const activeLocale = ref('pt-BR')
const form = ref({
  id: '',
  type: '',
  titleI18n: emptyI18nMap(),
  subtitleI18n: emptyI18nMap(),
  imageI18n: emptyI18nMap(),
})
const editing = ref(null)
const msg = ref('')
const uploading = ref(false)
const fileInput = ref(null)

const enabledLanguages = computed(() =>
  languages.value.filter((lang) => lang.enabled !== false),
)

const activeImage = computed(() => form.value.imageI18n[activeLocale.value] || '')

const previewUrl = computed(() => {
  const url = activeImage.value
  if (!url) return ''
  return bannerImageUrl(url)
})

watch(activeLocale, () => {
  msg.value = ''
})

async function loadLocales() {
  const res = await adminApi.locales.get()
  languages.value = resolveAdminLanguages(res.data)
  defaultLocale.value = res.data.defaultLocale || 'pt-BR'
  const enabled = enabledLanguages.value
  if (enabled.length) {
    activeLocale.value = enabled.some((l) => l.code === defaultLocale.value)
      ? defaultLocale.value
      : enabled[0].code
  }
}

async function load() {
  const res = await adminApi.banners.list()
  list.value = res.data
}

function displayTitle(item) {
  return pickI18nText(item.titleI18n, defaultLocale.value, item.title || '')
}

function displayImage(item, locale = defaultLocale.value) {
  const own = String(item.imageI18n?.[locale] || '').trim()
  if (own) return own
  return String(
    item.image
    || item.imageI18n?.['zh-CN']
    || item.imageI18n?.['pt-BR']
    || item.imageI18n?.['en-US']
    || '',
  ).trim()
}

function hasLocaleImage(item, locale) {
  return hasI18nLocale(item.imageI18n, locale)
}

function edit(item) {
  editing.value = item.id
  form.value = {
    id: item.id,
    type: item.type || '',
    titleI18n: normalizeI18nForm(item.titleI18n),
    subtitleI18n: normalizeI18nForm(item.subtitleI18n),
    imageI18n: normalizeI18nForm(item.imageI18n),
  }
  if (!enabledLanguages.value.some((l) => l.code === activeLocale.value)) {
    activeLocale.value = defaultLocale.value
  }
}

function resetForm() {
  editing.value = null
  form.value = {
    id: '',
    type: '',
    titleI18n: emptyI18nMap(),
    subtitleI18n: emptyI18nMap(),
    imageI18n: emptyI18nMap(),
  }
  msg.value = ''
}

async function save() {
  msg.value = ''
  if (editing.value) {
    await adminApi.banners.update(editing.value, form.value)
    msg.value = '已更新'
  } else {
    await adminApi.banners.create(form.value)
    msg.value = '已添加'
  }
  resetForm()
  await load()
}

async function remove(id) {
  if (!confirm('确定删除？')) return
  await adminApi.banners.remove(id)
  await load()
}

function pickFile() {
  fileInput.value?.click()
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
    const res = await adminApi.banners.upload(dataUrl)
    form.value.imageI18n[activeLocale.value] = res.data.url
    msg.value = `${activeLocale.value} 图片已上传`
  } catch (err) {
    msg.value = err.message || '上传失败'
  } finally {
    uploading.value = false
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

onMounted(async () => {
  await loadLocales()
  await load()
})
</script>

<template>
  <div class="admin-page bn-page">
    <p class="admin-page__subtitle">
      首页轮播完全由本页配置，前台不会使用内置图。每种语言单独上传图片；用户只看到当前语言已上传的 Banner。类型可填跳转路径，例如 /cms/2、/invite、/vip。
    </p>

    <div class="admin-page__form card bn-form">
      <h3>{{ editing ? '编辑' : '新增' }}轮播</h3>

      <div class="bn-locale-tabs">
        <button
          v-for="lang in enabledLanguages"
          :key="lang.code"
          type="button"
          class="bn-locale-tabs__btn"
          :class="{ active: activeLocale === lang.code }"
          @click="activeLocale = lang.code"
        >
          {{ lang.label }}
          <span class="bn-locale-tabs__code">{{ lang.code }}</span>
        </button>
      </div>
      <p class="bn-locale-hint">当前编辑语言：{{ activeLocale }}。切换到 Português (Brasil) 后需单独上传葡语图片。</p>

      <div class="admin-page__grid">
        <label>ID<input v-model="form.id" :disabled="!!editing" type="number" /></label>
        <label>类型<input v-model="form.type" placeholder="/cms/2 或 promo" /></label>
        <label class="full">
          标题 ({{ activeLocale }})
          <input v-model="form.titleI18n[activeLocale]" :placeholder="`请输入 ${activeLocale} 标题`" />
        </label>
        <label class="full">
          副标题 ({{ activeLocale }})
          <input v-model="form.subtitleI18n[activeLocale]" :placeholder="`请输入 ${activeLocale} 副标题`" />
        </label>
        <label class="full">
          图片地址 ({{ activeLocale }})
          <input
            v-model="form.imageI18n[activeLocale]"
            placeholder="/uploads/banners/xxx.jpg 或 https://..."
          />
        </label>
      </div>

      <div class="bn-upload">
        <input ref="fileInput" type="file" accept="image/*" class="bn-upload__input" @change="onFileChange" />
        <button class="btn btn--ghost btn--sm" type="button" :disabled="uploading" @click="pickFile">
          {{ uploading ? '上传中…' : `上传 ${activeLocale} 图片` }}
        </button>
        <span class="bn-upload__hint">保存到 /uploads/banners/，或填写图床链接</span>
      </div>

      <div v-if="previewUrl" class="bn-preview card">
        <span class="bn-preview__label">{{ activeLocale }} 预览</span>
        <img :src="previewUrl" alt="" class="bn-preview__img" />
      </div>

      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="save">保存</button>
        <button v-if="editing" class="btn btn--ghost" type="button" @click="resetForm">取消</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>

    <div class="admin-page__list">
      <article v-for="item in list" :key="item.id" class="admin-page__item card bn-item">
        <img
          v-if="displayImage(item)"
          :src="bannerImageUrl(displayImage(item))"
          alt=""
          class="admin-page__thumb"
        />
        <div class="bn-item__body">
          <strong>#{{ item.id }} {{ displayTitle(item) }}</strong>
          <div class="bn-item__i18n">
            <span v-for="lang in enabledLanguages" :key="lang.code" class="bn-item__tag">
              {{ lang.code }}: {{ hasI18nLocale(item.titleI18n, lang.code) ? (item.titleI18n[lang.code] || '—') : '未配置' }}
            </span>
          </div>
          <div class="bn-item__i18n">
            <span v-for="lang in enabledLanguages" :key="`img-${lang.code}`" class="bn-item__tag">
              {{ lang.code }}图: {{ hasLocaleImage(item, lang.code) ? '✓' : '未配置' }}
            </span>
          </div>
          <p class="text-muted">
            展示语言：{{ listConfiguredBannerLocales(item).join(', ') || '—' }}
          </p>
          <code>{{ displayImage(item) || '—' }}</code>
        </div>
        <div class="admin-page__item-actions">
          <button class="btn btn--ghost btn--sm" type="button" @click="edit(item)">编辑</button>
          <button class="btn btn--ghost btn--sm bn-btn-danger" type="button" @click="remove(item.id)">删除</button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.bn-locale-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg);
    font-size: 13px;
    cursor: pointer;

    &.active {
      border-color: var(--adm-primary);
      background: rgba(99, 102, 241, 0.08);
      color: var(--adm-primary);
      font-weight: 600;
    }
  }

  &__code {
    font-size: 11px;
    opacity: 0.7;
  }
}

.bn-locale-hint {
  margin: 0 0 14px;
  font-size: 12px;
  color: var(--adm-text-3);
}

.bn-upload {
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
    color: var(--adm-text-3);
  }
}

.bn-preview {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
  padding: 12px 14px !important;
  background: var(--adm-perm-bg) !important;
  box-shadow: none !important;

  &__label {
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-3);
    flex-shrink: 0;
  }

  &__img {
    max-width: 280px;
    max-height: 72px;
    object-fit: cover;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border);
  }
}

.bn-item {
  align-items: center;

  &__body code {
    display: block;
    margin-top: 6px;
    font-size: 11px;
    word-break: break-all;
    color: var(--adm-code-color);
  }

  &__i18n {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 6px 0 4px;
  }

  &__tag {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 8px;
    background: var(--adm-perm-bg);
    color: var(--adm-text-3);
  }
}

.bn-btn-danger {
  color: var(--adm-danger) !important;

  &:hover {
    background: rgba(248, 113, 113, 0.1) !important;
  }
}
</style>
