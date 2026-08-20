<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '@/api/admin'

const form = ref({
  displayCurrency: 'USDT',
  cnyPerUsdt: 7.25,
})
const msg = ref('')
const saving = ref(false)

const options = [
  {
    value: 'USDT',
    title: 'USDT',
    desc: '前台余额、充值档位、VIP、记录、合营金额全部显示 USDT，不做换算。底层记账本来就是 USDT。微信/支付宝扫码实际付款仍按人民币汇率换算。',
  },
  {
    value: 'CNY',
    title: '人民币 CNY',
    desc: '前台全部显示人民币，并按当前汇率自动换算。底层仍按 USDT 记账。',
  },
]

const rateHint = computed(() => {
  const n = Number(form.value.cnyPerUsdt)
  if (!(n > 0)) return ''
  return `当前汇率：1 USDT ≈ ${n} CNY（在「充值配置」里维护）`
})

async function load() {
  const res = await adminApi.displayCurrency.get()
  form.value.displayCurrency = res.data.displayCurrency === 'CNY' ? 'CNY' : 'USDT'
  form.value.cnyPerUsdt = Number(res.data.cnyPerUsdt) || 7.25
}

async function save() {
  saving.value = true
  msg.value = ''
  try {
    const res = await adminApi.displayCurrency.save({ displayCurrency: form.value.displayCurrency })
    form.value.displayCurrency = res.data.displayCurrency
    form.value.cnyPerUsdt = Number(res.data.cnyPerUsdt) || form.value.cnyPerUsdt
    msg.value = '已保存。请让前台 Ctrl+Shift+R 强刷一次（PWA 会缓存旧页面）'
  } catch (e) {
    msg.value = e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <p class="admin-page__subtitle">
      全站前台只能选一种展示货币。选 USDT 就全部是 USDT；选人民币就全部是 CNY，并按汇率自动换算。
    </p>

    <div class="admin-page__form card">
      <h3>默认金额</h3>
      <p class="text-muted admin-page__hint">{{ rateHint }}</p>
      <div class="dc-options">
        <label
          v-for="opt in options"
          :key="opt.value"
          class="dc-option"
          :class="{ 'dc-option--active': form.displayCurrency === opt.value }"
        >
          <input v-model="form.displayCurrency" type="radio" :value="opt.value" />
          <span class="dc-option__title">{{ opt.title }}</span>
          <span class="dc-option__desc">{{ opt.desc }}</span>
        </label>
      </div>
      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存设置' }}
        </button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.admin-page__hint {
  font-size: 12px;
  margin: -4px 0 14px;
}

.dc-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 16px;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
}

.dc-option {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.08));
  background: var(--adm-perm-bg, rgba(0, 0, 0, 0.15));
  color: var(--adm-text-2, #94a3b8);
  cursor: pointer;
  transition: all 0.2s;

  input { width: auto; }

  &__title {
    font-size: 16px;
    font-weight: 700;
    color: var(--adm-text, #f1f5f9);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.55;
  }

  &--active {
    border-color: rgba(99, 102, 241, 0.45);
    background: var(--adm-accent-dim, rgba(99, 102, 241, 0.18));
    color: var(--adm-text, #f1f5f9);
  }
}
</style>
