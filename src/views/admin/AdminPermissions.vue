<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { adminApi } from '@/api/admin'
import { useAdminTheme } from '@/composables/useAdminTheme'

const { shellClass } = useAdminTheme()

const staff = ref([])
const modules = ref([])
const form = ref({ username: '', password: '', role: 'agent', permissions: ['team'], linkedUserIds: '' })
const linkedDrafts = reactive({})
const savingLinkedId = ref(null)
const editing = ref(null)
const passwordModal = ref(null)
const passwordForm = ref({ password: '', confirm: '' })
const msg = ref('')

const moduleLabels = {
  dashboard: '数据中心',
  banners: '轮播图',
  cashback: '充值返现',
  first_deposit: '首存活动',
  vip: '会员等级',
  activities: '活动管理',
  deposits: '充值记录',
  withdrawals: '提现记录',
  locales: '多语言',
  display_currency: '默认金额',
  users: '前台用户',
  team: '代理中心',
  support: '客服配置',
  support_chat: '在线客服',
  payment: '收款配置',
  home_announcement: '首页公告',
  logs: '日志管理',
}

const createModules = computed(() => modulesForAssign(form.value.role))

function modulesForAssign(role) {
  return modules.value.filter((m) => {
    if (m.key === 'permissions' || m.key === 'support_chat') return false
    if (m.key === 'logs') return role === 'developer'
    return true
  })
}

function canAssignModules(role) {
  return role === 'agent' || role === 'developer'
}

function roleText(role) {
  if (role === 'admin') return '管理员'
  if (role === 'cs') return '客服'
  if (role === 'developer') return '开发人员'
  return '代理运营'
}

function userModules(user) {
  return (user.modules || []).filter((k) => k !== 'permissions')
}

function userInitial(username) {
  return (username || '?').slice(0, 1).toUpperCase()
}

function normalizeLinkedIds(user) {
  let ids = user?.linkedUserIds
  if (typeof ids === 'string') {
    try { ids = JSON.parse(ids) } catch { ids = [] }
  }
  if (Array.isArray(ids) && ids.length) {
    return [...new Set(ids.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))]
  }
  if (user?.linkedUserId) return [Number(user.linkedUserId)]
  return []
}

function formatLinkedIds(user) {
  return normalizeLinkedIds(user).join(', ')
}

function syncLinkedDrafts(list) {
  for (const key of Object.keys(linkedDrafts)) {
    delete linkedDrafts[key]
  }
  for (const user of list) {
    if (user.role === 'agent') {
      linkedDrafts[user.id] = formatLinkedIds(user)
    }
  }
}

async function load() {
  const [m, s] = await Promise.all([adminApi.permissions.modules(), adminApi.permissions.staff()])
  modules.value = m.data.filter((x) => x.key !== 'permissions')
  staff.value = s.data
  syncLinkedDrafts(staff.value)
}

function editPermissions(user) {
  if (editing.value === user.id) {
    editing.value = null
    return
  }
  editing.value = user.id
  form.value.permissions = [...(user.permissions || [])].filter((k) => k !== 'permissions')
}

function openPasswordModal(user) {
  passwordModal.value = user
  passwordForm.value = { password: '', confirm: '' }
}

function closePasswordModal() {
  passwordModal.value = null
  passwordForm.value = { password: '', confirm: '' }
}

function onRoleChange() {
  if (form.value.role === 'developer') {
    if (!form.value.permissions.includes('logs')) form.value.permissions.push('logs')
  } else if (form.value.role === 'agent') {
    form.value.permissions = form.value.permissions.filter((k) => k !== 'logs')
    if (!form.value.permissions.includes('team')) form.value.permissions.push('team')
  }
}

async function createStaff() {
  const role = form.value.role || 'agent'
  const payload = {
    username: form.value.username,
    password: form.value.password,
    role,
    permissions: role === 'cs' ? ['support_chat'] : form.value.permissions,
    linkedUserIds: role === 'agent' ? form.value.linkedUserIds : '',
  }
  await adminApi.permissions.createStaff(payload)
  form.value = { username: '', password: '', role: 'agent', permissions: ['team'], linkedUserIds: '' }
  msg.value = role === 'cs' ? '客服账号已创建' : role === 'developer' ? '开发人员账号已创建' : '账号已创建'
  await load()
}

async function saveLinkedUser(user) {
  const draft = String(linkedDrafts[user.id] ?? '').trim()
  savingLinkedId.value = user.id
  msg.value = ''
  try {
    const res = await adminApi.permissions.updateStaff(user.id, { linkedUserIds: draft })
    const saved = res.data
    const idx = staff.value.findIndex((item) => item.id === user.id)
    if (idx !== -1) staff.value[idx] = saved
    linkedDrafts[user.id] = formatLinkedIds(saved)
    msg.value = '已更新绑定前台用户'
  } catch (e) {
    alert(e.message || '保存失败')
  } finally {
    savingLinkedId.value = null
  }
}

async function savePermissions(id) {
  await adminApi.permissions.updatePermissions(id, form.value.permissions)
  editing.value = null
  msg.value = '权限已更新'
  await load()
}

async function savePassword() {
  const user = passwordModal.value
  if (!user) return
  const pwd = passwordForm.value.password.trim()
  const confirm = passwordForm.value.confirm.trim()
  if (pwd.length < 6) {
    alert('密码至少 6 位')
    return
  }
  if (pwd !== confirm) {
    alert('两次输入的密码不一致')
    return
  }
  await adminApi.permissions.updateStaff(user.id, { password: pwd })
  closePasswordModal()
  msg.value = `已更新 ${user.username} 的密码`
}

async function toggleEnabled(user) {
  const next = user.enabled === false
  const action = next ? '启用' : '停用'
  if (!confirm(`确定${action}账号 ${user.username}？${next ? '' : ' 停用后该账号将无法登录后台。'}`)) return
  try {
    await adminApi.permissions.updateStaff(user.id, { enabled: next })
    msg.value = `账号 ${user.username} 已${action}`
    await load()
  } catch (e) {
    alert(e.message)
  }
}

async function removeStaff(id) {
  if (!confirm('确定删除该账号？')) return
  try {
    await adminApi.permissions.removeStaff(id)
    msg.value = '账号已删除'
    await load()
  } catch (e) {
    alert(e.message)
  }
}

function togglePerm(key) {
  const i = form.value.permissions.indexOf(key)
  if (i === -1) form.value.permissions.push(key)
  else form.value.permissions.splice(i, 1)
}

onMounted(load)
</script>

<template>
  <div class="admin-page perm-page">
    <p class="admin-page__subtitle">
      管理后台登录账号：创建代理运营 / 客服 / 开发人员、分配模块权限、修改密码或停用账号
    </p>

    <p v-if="msg" class="admin-page__msg perm-page__msg">{{ msg }}</p>

    <section class="perm-create card">
      <header class="perm-create__head">
        <div class="perm-create__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" y1="8" x2="19" y2="14" />
            <line x1="22" y1="11" x2="16" y2="11" />
          </svg>
        </div>
        <div>
          <h3>新建后台账号</h3>
          <p>可创建代理运营、客服，或开发人员（可开通日志管理）</p>
        </div>
      </header>

      <div class="admin-page__grid perm-create__fields">
        <label>
          用户名
          <input v-model="form.username" placeholder="登录用户名" autocomplete="off" />
        </label>
        <label>
          密码
          <input v-model="form.password" type="password" placeholder="至少 6 位" autocomplete="new-password" />
        </label>
        <div class="perm-create__role full">
          <span class="perm-create__role-label">身份</span>
          <div class="perm-create__role-opts" role="radiogroup" aria-label="账号身份">
            <label class="perm-create__role-opt" :class="{ active: form.role === 'agent' }">
              <input v-model="form.role" type="radio" value="agent" @change="onRoleChange" />
              <strong>代理运营</strong>
              <small>按模块勾选权限，可绑定前台代理线</small>
            </label>
            <label class="perm-create__role-opt" :class="{ active: form.role === 'cs' }">
              <input v-model="form.role" type="radio" value="cs" @change="onRoleChange" />
              <strong>客服（在线客服）</strong>
              <small>仅可进入在线客服工作台接待用户</small>
            </label>
            <label class="perm-create__role-opt" :class="{ active: form.role === 'developer' }">
              <input v-model="form.role" type="radio" value="developer" @change="onRoleChange" />
              <strong>开发人员</strong>
              <small>可勾选日志管理及其他模块，不能管账号权限</small>
            </label>
          </div>
        </div>
        <label v-if="form.role === 'agent'" class="perm-create__linked">
          绑定前台用户 ID
          <input
            v-model="form.linkedUserIds"
            type="text"
            placeholder="多个一级代理用逗号分隔，如 1, 5, 12"
          />
          <small>每条代理线填一个一级前台用户 ID，其下级会自动归入团队</small>
        </label>
      </div>

      <template v-if="canAssignModules(form.role)">
        <p class="perm-create__label">初始模块权限</p>
        <div class="admin-page__perms perm-create__perms">
          <label v-for="m in createModules" :key="m.key">
            <input
              type="checkbox"
              :checked="form.permissions.includes(m.key)"
              @change="togglePerm(m.key)"
            />
            {{ m.label }}
          </label>
        </div>
      </template>
      <div v-else class="perm-create__cs-hint">
        <p class="perm-create__label">客服权限说明</p>
        <p>客服身份无需勾选模块：登录后只会看到「在线客服」，不能进入其他后台页面。</p>
      </div>

      <div class="admin-page__actions">
        <button class="btn btn--primary" type="button" @click="createStaff">创建账号</button>
      </div>
    </section>

    <section class="perm-list">
      <header class="perm-list__head">
        <h3>已有账号</h3>
        <span class="perm-list__count">{{ staff.length }} 个</span>
      </header>

      <article
        v-for="user in staff"
        :key="user.id"
        class="perm-card card"
        :class="{
          'perm-card--admin': user.role === 'admin',
          'perm-card--cs': user.role === 'cs',
          'perm-card--developer': user.role === 'developer',
          'perm-card--off': user.enabled === false,
          'perm-card--editing': editing === user.id,
        }"
      >
        <div class="perm-card__main">
          <div
            class="perm-card__avatar"
            :class="{
              'perm-card__avatar--admin': user.role === 'admin',
              'perm-card__avatar--cs': user.role === 'cs',
              'perm-card__avatar--developer': user.role === 'developer',
              'perm-card__avatar--off': user.enabled === false,
            }"
          >
            {{ userInitial(user.username) }}
          </div>

          <div class="perm-card__body">
            <div class="perm-card__title">
              <strong>{{ user.username }}</strong>
              <span class="perm-card__role">{{ roleText(user.role) }}</span>
              <span
                class="perm-card__status"
                :class="user.enabled === false ? 'perm-card__status--off' : 'perm-card__status--on'"
              >
                <i class="perm-card__dot" />
                {{ user.enabled === false ? '已停用' : '使用中' }}
              </span>
              <span v-if="user.role === 'admin'" class="perm-card__shield">系统保护</span>
            </div>

            <div v-if="userModules(user).length" class="perm-chips">
              <span v-for="key in userModules(user)" :key="key" class="perm-chip">
                {{ moduleLabels[key] || key }}
              </span>
            </div>
            <p v-else class="perm-card__empty-modules">未分配模块</p>

            <div v-if="user.role === 'agent'" class="perm-bind">
              <div class="perm-bind__head">
                <div>
                  <p class="perm-bind__title">绑定前台用户 ID</p>
                  <p class="perm-bind__hint">多个一级代理用逗号分隔，保存后立即生效</p>
                </div>
                <div v-if="normalizeLinkedIds(user).length" class="perm-bind__chips">
                  <span
                    v-for="id in normalizeLinkedIds(user)"
                    :key="`${user.id}-${id}`"
                    class="perm-bind__chip"
                  >
                    ID {{ id }}
                  </span>
                </div>
              </div>
              <div class="perm-bind__row">
                <input
                  v-model="linkedDrafts[user.id]"
                  type="text"
                  placeholder="如 1, 5, 12"
                  autocomplete="off"
                />
                <button
                  class="btn btn--primary btn--sm"
                  type="button"
                  :disabled="savingLinkedId === user.id"
                  @click="saveLinkedUser(user)"
                >
                  {{ savingLinkedId === user.id ? '保存中…' : '保存绑定' }}
                </button>
              </div>
            </div>

            <div v-if="editing === user.id && canAssignModules(user.role)" class="perm-edit card">
              <p class="perm-edit__title">调整模块权限</p>
              <div class="admin-page__perms">
                <label v-for="m in modulesForAssign(user.role)" :key="m.key">
                  <input
                    type="checkbox"
                    :checked="form.permissions.includes(m.key)"
                    @change="togglePerm(m.key)"
                  />
                  {{ m.label }}
                </label>
              </div>
              <div class="perm-edit__actions">
                <button class="btn btn--primary btn--sm" type="button" @click="savePermissions(user.id)">
                  保存权限
                </button>
                <button class="btn btn--ghost btn--sm" type="button" @click="editing = null">取消</button>
              </div>
            </div>
          </div>
        </div>

        <footer v-if="user.role === 'agent' || user.role === 'cs' || user.role === 'developer'" class="perm-card__foot">
          <div class="perm-actions">
            <button class="perm-action" type="button" @click="openPasswordModal(user)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
              改密码
            </button>
            <button
              v-if="canAssignModules(user.role)"
              class="perm-action"
              :class="{ 'perm-action--active': editing === user.id }"
              type="button"
              @click="editPermissions(user)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3" /><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></svg>
              {{ editing === user.id ? '收起权限' : '改权限' }}
            </button>
          </div>
          <div class="perm-actions perm-actions--danger">
            <button
              class="perm-action"
              :class="user.enabled === false ? 'perm-action--enable' : 'perm-action--warn'"
              type="button"
              @click="toggleEnabled(user)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>
              {{ user.enabled === false ? '启用账号' : '停用账号' }}
            </button>
            <button class="perm-action perm-action--danger" type="button" @click="removeStaff(user.id)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
              删除
            </button>
          </div>
        </footer>
      </article>
    </section>

    <Teleport to="body">
      <div v-if="passwordModal" class="adm-dialog-root admin-shell" :class="shellClass">
        <div class="adm-dialog-overlay" @click="closePasswordModal" />
        <div class="adm-dialog" role="dialog" aria-modal="true">
          <header class="adm-dialog__head">
            <div class="adm-dialog__head-text">
              <span class="adm-dialog__eyebrow">修改密码</span>
              <h3>{{ passwordModal.username }}</h3>
            </div>
            <button type="button" class="adm-dialog__close" aria-label="关闭" @click="closePasswordModal">×</button>
          </header>
          <label class="adm-dialog__field">
            <span>新密码</span>
            <input v-model="passwordForm.password" type="password" autocomplete="new-password" placeholder="至少 6 位" />
          </label>
          <label class="adm-dialog__field">
            <span>确认密码</span>
            <input v-model="passwordForm.confirm" type="password" autocomplete="new-password" />
          </label>
          <footer class="adm-dialog__foot">
            <button class="btn btn--ghost" type="button" @click="closePasswordModal">取消</button>
            <button class="btn btn--primary" type="button" @click="savePassword">保存密码</button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.perm-page__msg {
  margin-bottom: 16px;
}

/* ── 新建表单 ── */
.perm-create {
  margin-bottom: 28px;

  &__head {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    margin-bottom: 20px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--adm-card-border);

    h3 {
      margin: 0 0 4px;
      font-size: 16px;
      font-weight: 600;
      color: var(--adm-text);
      border: none;
      padding: 0;
    }

    p {
      margin: 0;
      font-size: 13px;
      color: var(--adm-text-3);
    }
  }

  &__icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: var(--adm-accent-dim);
    color: var(--adm-accent);
    border: 1px solid rgba(99, 102, 241, 0.25);

    svg {
      width: 22px;
      height: 22px;
    }
  }

  &__fields {
    margin-bottom: 12px;
  }

  &__role {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__role-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-text-2, #94a3b8);
  }

  &__role-opts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;

    @media (max-width: 900px) {
      grid-template-columns: 1fr;
    }
  }

  &__role-opt {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--adm-card-border, rgba(148, 163, 184, 0.25));
    background: var(--adm-perm-bg, rgba(15, 23, 42, 0.35));
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;

    input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }

    strong {
      font-size: 14px;
      color: var(--adm-text, #e2e8f0);
    }

    small {
      font-size: 12px;
      line-height: 1.4;
      color: var(--adm-text-3, #64748b);
    }

    &.active {
      border-color: rgba(34, 197, 94, 0.55);
      background: rgba(34, 197, 94, 0.1);
      box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.2);
    }
  }

  &__cs-hint {
    margin: 4px 0 12px;

    p:last-child {
      margin: 0;
      font-size: 13px;
      color: var(--adm-text-3, #64748b);
    }
  }

  &__linked {
    grid-column: 1 / -1;

    small {
      font-size: 11px;
      color: var(--adm-text-3);
      line-height: 1.4;
    }
  }

  &__label {
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: var(--adm-text-3);
    margin: 0 0 10px;
    text-transform: uppercase;
  }

  &__perms {
    margin-bottom: 18px;
  }
}

/* ── 账号列表 ── */
.perm-list {
  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;

    h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: var(--adm-text);
    }
  }

  &__count {
    font-size: 12px;
    font-weight: 500;
    color: var(--adm-text-3);
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);
  }
}

.perm-card {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0 !important;
  overflow: hidden;
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }

  &:hover {
    transform: none;
  }

  &--admin {
    border-color: rgba(245, 197, 24, 0.22) !important;
    background: linear-gradient(135deg, var(--adm-card) 0%, var(--adm-gold-dim) 120%);
  }

  &--cs {
    border-color: rgba(34, 197, 94, 0.28) !important;
  }

  &--off {
    opacity: 0.88;

    .perm-card__avatar {
      filter: grayscale(0.6);
    }
  }

  &--editing {
    border-color: rgba(99, 102, 241, 0.35) !important;
    box-shadow: 0 0 0 1px rgba(99, 102, 241, 0.12), var(--adm-shadow);
  }

  &__main {
    display: flex;
    gap: 16px;
    padding: 18px 20px;
    align-items: flex-start;
  }

  &__avatar {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 18px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, #6366f1, #8b5cf6);
    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.35);

    &--admin {
      background: linear-gradient(135deg, #d97706, #f5c518);
      box-shadow: 0 4px 12px rgba(245, 197, 24, 0.3);
      color: #1e1b0f;
    }

    &--cs {
      background: linear-gradient(135deg, #16a34a, #22c55e);
      box-shadow: 0 4px 12px rgba(34, 197, 94, 0.3);
    }

    &--off {
      background: linear-gradient(135deg, #64748b, #475569);
      box-shadow: none;
    }
  }

  &__body {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;

    strong {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
  }

  &__role {
    font-size: 12px;
    color: var(--adm-text-3);
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--adm-perm-bg);
    border: 1px solid var(--adm-card-border);
  }

  &__status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;

    &--on {
      color: var(--adm-success);
      background: rgba(52, 211, 153, 0.12);
    }

    &--off {
      color: var(--adm-danger);
      background: rgba(248, 113, 113, 0.12);
    }
  }

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    flex-shrink: 0;
  }

  &__shield {
    font-size: 11px;
    font-weight: 600;
    color: var(--adm-gold);
    padding: 3px 8px;
    border-radius: 6px;
    background: var(--adm-gold-dim);
    border: 1px solid rgba(245, 197, 24, 0.25);
  }

  &__empty-modules {
    font-size: 12px;
    color: var(--adm-text-3);
    margin: 0;
  }

  &__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    padding: 12px 20px;
    border-top: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg);
  }
}

.perm-bind {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(99, 102, 241, 0.2);
  background: var(--adm-perm-bg);

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
  }

  &__title {
    margin: 0 0 4px;
    font-size: 13px;
    font-weight: 600;
    color: var(--adm-text);
  }

  &__hint {
    margin: 0;
    font-size: 11px;
    color: var(--adm-text-3);
    line-height: 1.45;
  }

  &__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__chip {
    font-size: 11px;
    font-weight: 600;
    color: var(--adm-accent);
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--adm-accent-dim);
    border: 1px solid rgba(99, 102, 241, 0.25);
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: stretch;

    input {
      flex: 1;
      min-width: 200px;
      font-size: 14px;
    }

    .btn {
      min-width: 108px;
      align-self: stretch;
    }
  }
}

.perm-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.perm-chip {
  font-size: 11px;
  font-weight: 500;
  color: var(--adm-text-2);
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--adm-perm-bg);
  border: 1px solid var(--adm-card-border);
  transition: border-color 0.15s;

  .perm-card--admin & {
    border-color: rgba(245, 197, 24, 0.2);
    background: rgba(245, 197, 24, 0.06);
  }
}

.perm-edit {
  margin-top: 14px;
  padding: 14px 16px !important;
  border-color: rgba(99, 102, 241, 0.25) !important;
  background: var(--adm-perm-bg) !important;
  box-shadow: none !important;

  &__title {
    margin: 0 0 10px;
    font-size: 12px;
    font-weight: 600;
    color: var(--adm-accent);
    letter-spacing: 0.03em;
  }

  &__actions {
    display: flex;
    gap: 8px;
    margin-top: 12px;
  }
}

/* ── 操作按钮组 ── */
.perm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;

  &--danger {
    padding-left: 10px;
    border-left: 1px solid var(--adm-card-border);

    @media (max-width: 640px) {
      padding-left: 0;
      border-left: none;
      width: 100%;
      padding-top: 8px;
      border-top: 1px solid var(--adm-card-border);
    }
  }
}

.perm-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-card);
  color: var(--adm-text-2);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s;
  white-space: nowrap;

  svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    opacity: 0.75;
  }

  &:hover {
    color: var(--adm-text);
    border-color: var(--adm-accent);
    background: var(--adm-accent-dim);

    svg { opacity: 1; }
  }

  &--active {
    color: var(--adm-accent);
    border-color: rgba(99, 102, 241, 0.45);
    background: var(--adm-accent-dim);
  }

  &--warn {
    &:hover {
      color: var(--adm-danger);
      border-color: rgba(248, 113, 113, 0.4);
      background: rgba(248, 113, 113, 0.08);
    }
  }

  &--enable {
    color: var(--adm-success);
    border-color: rgba(52, 211, 153, 0.35);
    background: rgba(52, 211, 153, 0.08);

    &:hover {
      background: rgba(52, 211, 153, 0.14);
      border-color: rgba(52, 211, 153, 0.5);
    }
  }

  &--danger {
    &:hover {
      color: var(--adm-danger);
      border-color: rgba(248, 113, 113, 0.45);
      background: rgba(248, 113, 113, 0.1);
    }
  }
}

/* ── 弹窗（与前台用户页一致）── */
.adm-dialog-root {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  animation: adm-dialog-in 0.22s ease;
}

.adm-dialog-overlay {
  position: absolute;
  inset: 0;
  background: rgba(8, 10, 18, 0.62);
  backdrop-filter: blur(6px);
}

.adm-dialog {
  position: relative;
  width: 100%;
  max-width: 440px;
  background: var(--adm-card, #fff);
  border: 1px solid var(--adm-card-border);
  border-radius: 20px;
  box-shadow:
    0 0 0 1px rgba(99, 102, 241, 0.12),
    0 24px 64px rgba(0, 0, 0, 0.45);
  padding: 22px 22px 18px;
  animation: adm-dialog-panel 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.adm-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.adm-dialog__head-text h3 {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--adm-text);
  margin: 0;
}

.adm-dialog__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--adm-accent);
  margin-bottom: 4px;
}

.adm-dialog__close {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--adm-card-border);
  background: var(--adm-input-bg, transparent);
  color: var(--adm-text-2);
  font-size: 22px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s;
  cursor: pointer;

  &:hover {
    color: var(--adm-text);
    border-color: var(--adm-accent);
    background: var(--adm-accent-dim);
  }
}

.adm-dialog__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;

  span {
    font-size: 12px;
    font-weight: 500;
    color: var(--adm-text-2);
  }

  input {
    width: 100%;
    font-size: 15px;
  }
}

.adm-dialog__foot {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  padding-top: 6px;
  border-top: 1px solid var(--adm-card-border);
  margin-top: 4px;

  .btn {
    min-width: 96px;
    padding: 11px 18px;
  }
}

@keyframes adm-dialog-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes adm-dialog-panel {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
