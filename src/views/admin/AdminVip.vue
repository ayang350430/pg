<script setup>
import { ref, onMounted } from 'vue'
import { adminApi } from '@/api/admin'

const list = ref([])
const form = ref(emptyLevel())
const editing = ref(null)
const msg = ref('')

function emptyLevel() {
  return {
    level: 0, name: '', upgradeBonus: 0, singleWithdraw: 500,
    dayWithdraw: 2000, dayWithdrawCount: 3, dailyWithdrawLimit: 2000,
    withdrawFee: 0, totalRecharge: 0, totalBet: 0,
  }
}

async function load() {
  const res = await adminApi.vip.list()
  list.value = res.data
}

function edit(item) {
  editing.value = item.level
  form.value = { ...item }
}

function resetForm() {
  editing.value = null
  form.value = emptyLevel()
}

async function save() {
  if (editing.value !== null) {
    await adminApi.vip.update(editing.value, form.value)
    msg.value = '已更新'
  } else {
    await adminApi.vip.create(form.value)
    msg.value = '已添加'
  }
  resetForm()
  await load()
}

async function remove(level) {
  if (!confirm('确定删除该等级？')) return
  try {
    await adminApi.vip.remove(level)
    await load()
  } catch (e) {
    alert(e.message)
  }
}

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <h2>会员等级</h2>
    <div class="admin-page__form card">
      <h3>{{ editing !== null ? '编辑' : '新增' }} VIP</h3>
      <div class="admin-page__grid">
        <label>等级<input v-model.number="form.level" :disabled="editing !== null" type="number" /></label>
        <label>名称<input v-model="form.name" /></label>
        <label>升级礼金<input v-model.number="form.upgradeBonus" type="number" /></label>
        <label>单笔提现<input v-model.number="form.singleWithdraw" type="number" /></label>
        <label>每日次数<input v-model.number="form.dayWithdrawCount" type="number" /></label>
        <label>每日限额<input v-model.number="form.dailyWithdrawLimit" type="number" /></label>
        <label>手续费 %<input v-model.number="form.withdrawFee" type="number" step="0.1" /></label>
        <label>升级需充值<input v-model.number="form.totalRecharge" type="number" /></label>
        <label>升级需投注<input v-model.number="form.totalBet" type="number" /></label>
      </div>
      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="save">保存</button>
        <button v-if="editing !== null" class="btn btn--ghost" type="button" @click="resetForm">取消</button>
      </div>
      <p v-if="msg" class="admin-page__msg">{{ msg }}</p>
    </div>
    <div class="admin-page__list">
      <div v-for="item in list" :key="item.level" class="admin-page__item card">
        <div>
          <strong>Lv{{ item.level }} {{ item.name }}</strong>
          <p class="text-muted">充值≥{{ item.totalRecharge }} · 投注≥{{ item.totalBet }}</p>
        </div>
        <div class="admin-page__item-actions">
          <button class="btn btn--ghost btn--sm" type="button" @click="edit(item)">编辑</button>
          <button class="btn btn--ghost btn--sm" type="button" @click="remove(item.level)">删除</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';
</style>
