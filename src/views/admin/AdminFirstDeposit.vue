<script setup>
import { ref, onMounted } from 'vue'
import { adminApi } from '@/api/admin'

const form = ref({ title: '', bonusPercent: 0, minDeposit: 0, content: '', enabled: true })
const msg = ref('')

async function load() {
  const res = await adminApi.firstDeposit.get()
  if (res.data) {
    form.value = {
      ...res.data,
      enabled: res.data.enabled === true,
    }
  }
}

async function save() {
  await adminApi.firstDeposit.save(form.value)
  msg.value = '首存活动已保存'
}

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <p class="admin-page__subtitle">配置前台首存奖励比例、最低充值门槛与活动说明页内容</p>

    <div class="admin-page__form card">
      <div class="admin-page__grid">
        <label>标题<input v-model="form.title" /></label>
        <label>首存 bonus 比例 (%)<input v-model.number="form.bonusPercent" type="number" step="0.1" /></label>
        <label>最低充值 (USDT)<input v-model.number="form.minDeposit" type="number" /></label>
        <label class="full">活动说明 (HTML)<textarea v-model="form.content" rows="6" /></label>
      </div>

      <label class="fd-switch-row">
        <span>启用首存活动</span>
        <span class="fd-switch-row__control">
          <input v-model="form.enabled" type="checkbox" class="fd-switch-row__input" />
          <span class="fd-switch-row__status">{{ form.enabled ? '已开启' : '已关闭' }}</span>
        </span>
      </label>

      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="save">保存</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.fd-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 4px 0 16px;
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
    text-align: right;
  }
}
</style>
