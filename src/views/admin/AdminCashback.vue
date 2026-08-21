<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '@/api/admin'
import { emptyI18nMap, normalizeI18nForm } from '@/composables/useActivityI18n'
import { resolveAdminLanguages } from '@/admin/localeCatalog'

const setting = ref({
  title: '',
  bonusPercent: 0,
  minDeposit: 0,
  content: '',
  contentI18n: emptyI18nMap(),
  enabled: true,
})
const gifts = ref([])
const languages = ref([])
const activeLocale = ref('pt-BR')
const newGift = ref({ money: '', gift: '' })
const msg = ref('')
const msgError = ref(false)
let msgTimer = null

const cmsUrl = computed(() => `${window.location.origin}/cms/3`)

const enabledLanguages = computed(() =>
  languages.value.filter((lang) => lang.enabled !== false),
)

const activeLangLabel = computed(() =>
  enabledLanguages.value.find((l) => l.code === activeLocale.value)?.label || activeLocale.value,
)

function showMsg(text, isError = false) {
  msg.value = text
  msgError.value = isError
  if (msgTimer) clearTimeout(msgTimer)
  msgTimer = setTimeout(() => {
    msg.value = ''
    msgError.value = false
  }, 4000)
}

function formatMoney(val) {
  return Number(val || 0).toFixed(2)
}

function giftBonusRate(row) {
  const money = Number(row.money)
  const gift = Number(row.gift)
  if (!money || gift <= 0) return '—'
  return `${Math.round((gift / money) * 100)}%`
}

async function loadLocales() {
  const res = await adminApi.locales.get()
  languages.value = resolveAdminLanguages(res.data)
  activeLocale.value = res.data.defaultLocale || 'pt-BR'
}

async function load() {
  const res = await adminApi.cashback.get()
  const data = res.data.setting || {}
  setting.value = {
    ...setting.value,
    ...data,
    enabled: data.enabled === true,
    contentI18n: normalizeI18nForm(data.contentI18n),
  }
  gifts.value = res.data.rechargeGifts || []
}

async function saveSetting() {
  try {
    await adminApi.cashback.save({ setting: setting.value })
    showMsg('返现规则已保存')
    await load()
  } catch (err) {
    showMsg(err.message || '保存失败', true)
  }
}

async function saveGift(row) {
  try {
    await adminApi.cashback.updateGift(row.id, {
      money: Number(row.money),
      gift: Number(row.gift),
    })
    showMsg(`${formatMoney(row.money)} USDT 档位已更新`)
    await load()
  } catch (err) {
    showMsg(err.message || '保存失败', true)
  }
}

async function addGift() {
  try {
    await adminApi.cashback.createGift({
      money: Number(newGift.value.money),
      gift: Number(newGift.value.gift),
    })
    newGift.value = { money: '', gift: '' }
    showMsg('充值档位已添加')
    await load()
  } catch (err) {
    showMsg(err.message || '添加失败', true)
  }
}

async function removeGift(row) {
  if (!confirm(`确定删除 ${row.money} USDT 档位？`)) return
  try {
    await adminApi.cashback.removeGift(row.id)
    showMsg(`${row.money} USDT 档位已删除`)
    await load()
  } catch (err) {
    showMsg(err.message || '删除失败', true)
  }
}

function openCmsPreview() {
  window.open(cmsUrl.value, '_blank', 'noopener,noreferrer')
}

onMounted(async () => {
  await loadLocales()
  await load()
})
</script>

<template>
  <div class="admin-page cb-page">
    <p class="admin-page__subtitle">
      上方配置前台活动说明页（/cms/3），下方配置充值页可选档位及实际赠送金额
    </p>

    <!-- 返现规则 -->
    <section class="cb-panel card">
      <header class="cb-panel__head">
        <div class="cb-panel__icon cb-panel__icon--rules" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        </div>
        <div class="cb-panel__head-text">
          <div class="cb-panel__title-row">
            <h3>返现规则</h3>
            <span
              class="cb-status"
              :class="setting.enabled ? 'cb-status--on' : 'cb-status--off'"
            >
              {{ setting.enabled ? '已启用' : '已关闭' }}
            </span>
          </div>
          <p>
            活动说明页展示用。「返现比例」仅作文案展示，实际到账赠送由下方充值档位决定。
          </p>
          <button type="button" class="cb-link-chip" @click="openCmsPreview">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            /cms/3 预览
          </button>
        </div>
      </header>

      <div class="cb-locale-bar">
        <span class="cb-locale-bar__label">说明语言</span>
        <div class="cb-locale-tabs">
          <button
            v-for="lang in enabledLanguages"
            :key="lang.code"
            type="button"
            class="cb-locale-tabs__btn"
            :class="{ active: activeLocale === lang.code }"
            @click="activeLocale = lang.code"
          >
            {{ lang.label }}
            <span class="cb-locale-tabs__code">{{ lang.code }}</span>
          </button>
        </div>
      </div>

      <div class="cb-fields">
        <label class="cb-field cb-field--full">
          <span>活动标题</span>
          <input v-model="setting.title" placeholder="如 Recharge Cashback +10%" />
        </label>
        <div class="cb-fields__row">
          <label class="cb-field">
            <span>返现比例 (%)</span>
            <input v-model.number="setting.bonusPercent" type="number" step="0.1" min="0" />
          </label>
          <label class="cb-field">
            <span>最低充值 (USDT)</span>
            <input v-model.number="setting.minDeposit" type="number" min="0" step="1" />
          </label>
        </div>
        <div class="cb-editor card">
          <div class="cb-editor__head">
            <span>说明 HTML</span>
            <span class="cb-editor__badge">{{ activeLangLabel }} · {{ activeLocale }}</span>
          </div>
          <textarea
            v-model="setting.contentI18n[activeLocale]"
            rows="5"
            :placeholder="`请输入 ${activeLocale} 活动说明 HTML`"
          />
        </div>
      </div>

      <label class="cb-switch-row">
        <span>启用返现活动</span>
        <span class="cb-switch-row__control">
          <input v-model="setting.enabled" type="checkbox" class="cb-switch-row__input" />
          <span class="cb-switch-row__status">{{ setting.enabled ? '已开启' : '已关闭' }}</span>
        </span>
      </label>

      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="saveSetting">保存规则</button>
      </div>
    </section>

    <!-- 充值档位 -->
    <section class="cb-panel card">
      <header class="cb-panel__head">
        <div class="cb-panel__icon cb-panel__icon--tiers" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
            <line x1="12" y1="12" x2="12" y2="16" />
            <line x1="10" y1="14" x2="14" y2="14" />
          </svg>
        </div>
        <div class="cb-panel__head-text">
          <div class="cb-panel__title-row">
            <h3>充值档位赠送</h3>
            <span class="cb-count">{{ gifts.length }} 档</span>
          </div>
          <p>用户充值页可选金额及固定赠送，下单时赠送一并入账。</p>
        </div>
      </header>

      <div class="cb-table-wrap">
        <table v-if="gifts.length" class="cb-table">
          <thead>
            <tr>
              <th>充值 (USDT)</th>
              <th>赠送 (USDT)</th>
              <th>折合比例</th>
              <th class="cb-table__ops-col">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in gifts" :key="g.id">
              <td>
                <input v-model.number="g.money" type="number" step="0.01" min="0.01" class="cb-table__input" />
              </td>
              <td>
                <input v-model.number="g.gift" type="number" step="0.01" min="0" class="cb-table__input cb-table__input--gift" />
              </td>
              <td>
                <span class="cb-rate">{{ giftBonusRate(g) }}</span>
              </td>
              <td class="cb-table__ops">
                <button class="cb-action" type="button" @click="saveGift(g)">保存</button>
                <button class="cb-action cb-action--danger" type="button" @click="removeGift(g)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="cb-empty">暂无充值档位，请在下方添加</p>
      </div>

      <div class="cb-add card">
        <p class="cb-add__title">新增档位</p>
        <div class="cb-add__row">
          <label class="cb-field">
            <span>充值 (USDT)</span>
            <input v-model.number="newGift.money" type="number" step="0.01" placeholder="150" />
          </label>
          <label class="cb-field">
            <span>赠送 (USDT)</span>
            <input v-model.number="newGift.gift" type="number" step="0.01" placeholder="30" />
          </label>
          <button class="btn btn--primary" type="button" @click="addGift">添加档位</button>
        </div>
      </div>
    </section>

    <Teleport to="body">
      <Transition name="cb-toast">
        <p v-if="msg" class="cb-toast" :class="{ 'cb-toast--error': msgError }">{{ msg }}</p>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.cb-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* ── 面板头部 ── */
.cb-panel {
  padding: 0 !important;
  overflow: hidden;

  &__head {
    display: flex;
    gap: 14px;
    padding: 20px 22px 16px;
    border-bottom: 1px solid var(--adm-card-border);
  }

  &__icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;

    svg {
      width: 22px;
      height: 22px;
    }

    &--rules {
      background: var(--adm-accent-dim);
      color: var(--adm-accent);
      border: 1px solid rgba(99, 102, 241, 0.25);
    }

    &--tiers {
      background: var(--adm-gold-dim);
      color: var(--adm-gold);
      border: 1px solid rgba(245, 197, 24, 0.25);
    }
  }

  &__head-text {
    flex: 1;
    min-width: 0;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--adm-text);
      border: none;
      padding: 0;
    }

    p {
      margin: 6px 0 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--adm-text-3);
    }
  }

  &__title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
}

.cb-status {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;

  &--on {
    color: var(--adm-success);
    background: rgba(52, 211, 153, 0.12);
  }

  &--off {
    color: var(--adm-text-3);
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);
  }
}

.cb-count {
  font-size: 12px;
  font-weight: 500;
  color: var(--adm-text-3);
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--adm-perm-bg);
  border: 1px solid var(--adm-card-border);
}

.cb-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg);
  color: var(--adm-link-color);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s;

  svg {
    width: 14px;
    height: 14px;
  }

  &:hover {
    border-color: var(--adm-accent);
    background: var(--adm-accent-dim);
  }
}

/* ── 语言切换 ── */
.cb-locale-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 22px;
  background: var(--adm-perm-bg);
  border-bottom: 1px solid var(--adm-card-border);

  &__label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--adm-text-3);
    flex-shrink: 0;
  }
}

.cb-locale-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 8px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-card);
    color: var(--adm-text-2);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.18s;

    &.active {
      border-color: rgba(99, 102, 241, 0.45);
      background: var(--adm-accent-dim);
      color: var(--adm-text);
    }
  }

  &__code {
    font-size: 10px;
    opacity: 0.7;
    font-family: 'SF Mono', 'Consolas', monospace;
  }
}

/* ── 表单 ── */
.cb-fields {
  padding: 18px 22px 0;
}

.cb-fields__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 14px;

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
}

.cb-field {
  display: flex;
  flex-direction: column;
  gap: 6px;

  span {
    font-size: 12px;
    font-weight: 500;
    color: var(--adm-text-2);
  }

  &--full {
    width: 100%;
  }

  input {
    width: 100%;
  }
}

.cb-editor {
  margin-top: 16px;
  padding: 14px 16px !important;
  border-color: rgba(99, 102, 241, 0.2) !important;
  background: var(--adm-perm-bg) !important;
  box-shadow: none !important;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    font-size: 12px;
    font-weight: 500;
    color: var(--adm-text-2);
  }

  &__badge {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 6px;
    background: var(--adm-accent-dim);
    color: var(--adm-accent);
    border: 1px solid rgba(99, 102, 241, 0.25);
  }

  textarea {
    width: 100%;
    min-height: 100px;
    font-family: 'SF Mono', 'Consolas', monospace;
    font-size: 12px;
    line-height: 1.55;
  }
}

.cb-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 16px 22px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-perm-bg);
  font-size: 14px;
  color: var(--adm-text);
  cursor: default;

  &__control {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  &__input {
    width: 18px !important;
    height: 18px;
    margin: 0;
    accent-color: var(--adm-accent);
    cursor: pointer;
  }

  &__status {
    font-size: 13px;
    color: var(--adm-text-2);
    min-width: 48px;
  }
}

.cb-panel .admin-page__actions {
  padding: 0 22px 20px;
  margin-top: 0;
}

/* ── 档位表格 ── */
.cb-table-wrap {
  padding: 0 22px;
}

.cb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;

  th, td {
    padding: 12px 10px;
    text-align: left;
    border-bottom: 1px solid var(--adm-card-border);
    vertical-align: middle;
  }

  th {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--adm-text-3);
    padding-top: 16px;
  }

  tbody tr:hover {
    background: var(--adm-card-hover);
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  &__ops-col {
    width: 140px;
    text-align: right;
  }

  &__ops {
    text-align: right;
    white-space: nowrap;
  }

  &__input {
    width: 100%;
    max-width: 120px;
    font-size: 15px;
    font-weight: 700;
    color: var(--adm-text);

    &--gift {
      color: var(--adm-gold);
    }
  }
}

.cb-rate {
  display: inline-block;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--adm-success);
  background: rgba(52, 211, 153, 0.1);
  border: 1px solid rgba(52, 211, 153, 0.2);
}

.cb-empty {
  margin: 0;
  padding: 28px 0;
  text-align: center;
  font-size: 13px;
  color: var(--adm-text-3);
}

.cb-action {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  margin-left: 4px;
  border-radius: 8px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-card);
  color: var(--adm-text-2);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s;

  &:hover {
    color: var(--adm-text);
    border-color: var(--adm-accent);
    background: var(--adm-accent-dim);
  }

  &--danger:hover {
    color: var(--adm-danger);
    border-color: rgba(248, 113, 113, 0.4);
    background: rgba(248, 113, 113, 0.08);
  }
}

/* ── 新增档位 ── */
.cb-add {
  margin: 16px 22px 22px;
  padding: 16px 18px !important;
  border-style: dashed !important;
  border-color: rgba(99, 102, 241, 0.3) !important;
  background: var(--adm-perm-bg) !important;
  box-shadow: none !important;

  &__title {
    margin: 0 0 12px;
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-accent);
    letter-spacing: 0.03em;
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 14px;

    .cb-field input {
      width: 130px;
    }

    .btn {
      margin-bottom: 1px;
    }
  }
}

/* ── Toast ── */
.cb-toast {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10001;
  margin: 0;
  padding: 11px 20px;
  font-size: 13px;
  font-weight: 500;
  color: var(--adm-success);
  background: var(--adm-card);
  border: 1px solid rgba(52, 211, 153, 0.35);
  border-radius: 12px;
  box-shadow: var(--adm-shadow);
  backdrop-filter: blur(8px);

  &--error {
    color: var(--adm-danger);
    border-color: rgba(248, 113, 113, 0.35);
  }
}

.cb-toast-enter-active,
.cb-toast-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.cb-toast-enter-from,
.cb-toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(10px);
}
</style>
