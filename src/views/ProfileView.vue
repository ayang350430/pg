<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import { useSupportStore } from '@/stores/supportConfig'
import { openLogin } from '@/composables/useAuthModal'
import { openCustomerSupport } from '@/composables/useSupport'
import { openLanguagePicker } from '@/composables/useLocale'
import { useAppTheme } from '@/composables/useAppTheme'
import api from '@/api'
import { copyToClipboard } from '@/utils/clipboard'
import { AVATAR_PRESETS, resolveAvatarSrc, avatarInitial, fileToAvatarDataUrl } from '@/utils/avatar'
import { PARTNERSHIP_SEEN_KEY } from '@/data/partnershipPlan'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()
const { unit, usdtToDisplay, gameWalletDisplay } = useDisplayCurrency()
const support = useSupportStore()
const { appTheme, setAppTheme } = useAppTheme()

const copyTip = ref('')
const vipInfo = ref(null)
const showAvatarModal = ref(false)
const avatarPresets = ref([...AVATAR_PRESETS])
const avatarBusy = ref(false)
const avatarTip = ref('')
const avatarInput = ref(null)

const showPartnershipBadge = computed(() => !localStorage.getItem(PARTNERSHIP_SEEN_KEY))

const avatarSrc = computed(() => resolveAvatarSrc(auth.user))
const avatarLetter = computed(() => avatarInitial(auth.user))

const vipLevel = computed(() => auth.user?.vipLevel ?? 0)
const nextVipLevel = computed(() => vipLevel.value + 1)

const vipProgress = computed(() => {
  const recharge = auth.user?.rechargeProgress ?? 0
  const bet = auth.user?.betProgress ?? 0
  return Math.min(100, Math.round((recharge + bet) / 2))
})

const pointsNeeded = computed(() => {
  const next = vipInfo.value?.next
  if (!next || !auth.user) return 0
  const rechargeGap = Math.max(0, Number(next.totalRecharge || 0) - Number(auth.user.totalRecharge || 0))
  const betGap = Math.max(0, Number(next.totalBet || 0) - Number(auth.user.totalBet || 0))
  return Math.ceil(Math.max(rechargeGap, betGap))
})

const vipPerks = [
  { key: 'dailyBonus', iconClass: 'icon-aixin' },
  { key: 'promotionBonus', iconClass: 'icon-dianzan' },
  { key: 'exclusiveGift', iconClass: 'icon-version' },
  { key: 'birthdayBonus', iconClass: 'icon-friendfill' },
]

const balanceActions = [
  { key: 'deposit', labelKey: 'wallet.deposit', route: '/deposit', icon: 'deposit' },
  { key: 'withdraw', labelKey: 'wallet.withdraw', route: '/account?tab=withdraw', icon: 'withdraw' },
]

function handleBalanceAction(item) {
  router.push(item.route)
}

const activityGrid = [
  { key: 'betRecords', labelKey: 'profile.betRecords', route: '/play-record', iconClass: 'icon-edit' },
  { key: 'invite', labelKey: 'nav.invite', route: '/invite', iconClass: 'icon-share' },
  { key: 'fundRecords', labelKey: 'profile.fundRecords', route: '/account?tab=history', iconClass: 'icon-version' },
  { key: 'selfRebate', labelKey: 'profile.selfRebate', route: '/rebate', iconClass: 'icon-dianzan' },
  { key: 'activityRecords', labelKey: 'profile.activityRecords', route: '/events', iconClass: 'icon-aixin' },
  { key: 'accountSecurity', labelKey: 'profile.accountSecurity', route: '/bind', iconClass: 'icon-password' },
  { key: 'helpCenter', labelKey: 'profile.helpCenter', route: '/cms/5', iconClass: 'icon-help' },
]

async function loadProfileData() {
  if (!auth.isLoggedIn) return
  wallet.clearBalanceNotice()
  await Promise.all([
    auth.fetchProfile(),
    wallet.fetchBalance(true),
    api.getVipInfo().then((res) => { vipInfo.value = res.data }).catch(() => {}),
  ])
}

onMounted(loadProfileData)

watch(
  () => route.name,
  (name) => {
    if (name === 'Profile' && auth.isLoggedIn) loadProfileData()
  },
)

function toggleTheme() {
  setAppTheme(appTheme.value === 'dark' ? 'light' : 'dark')
}

function logout() {
  auth.logout()
  router.push('/')
}


function go(path) {
  router.push(path)
}

function openSupport() {
  openCustomerSupport(router)
}

async function copyId() {
  const ok = await copyToClipboard(String(auth.user?.id || ''))
  if (!ok) return
  copyTip.value = t('profile.copySuccess')
  setTimeout(() => { copyTip.value = '' }, 2000)
}

async function refreshBalance() {
  if (wallet.balanceRefreshing) return
  await wallet.fetchBalance(true, { recoverPg: true })
  if (auth.user) {
    auth.user.balance = wallet.balance
    auth.user.gameBalance = wallet.gameBalance
  }
}


async function openAvatarModal() {
  showAvatarModal.value = true
  avatarTip.value = ''
  try {
    const res = await api.getAvatarPresets()
    if (res.data?.presets?.length) avatarPresets.value = res.data.presets
  } catch { /* keep defaults */ }
}

function closeAvatarModal() {
  showAvatarModal.value = false
  avatarBusy.value = false
}

async function applyAvatar(payload) {
  avatarBusy.value = true
  avatarTip.value = ''
  try {
    const res = await api.updateAvatar(payload)
    auth.user = res.data
    localStorage.setItem('pg_user', JSON.stringify(res.data))
    avatarTip.value = t('profile.avatarUpdated')
    setTimeout(closeAvatarModal, 600)
  } catch (e) {
    avatarTip.value = e.message || 'failed'
  } finally {
    avatarBusy.value = false
  }
}

function pickPreset(url) {
  if (avatarBusy.value) return
  applyAvatar({ preset: url })
}

function triggerUpload() {
  avatarInput.value?.click()
}

async function onAvatarFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  avatarBusy.value = true
  avatarTip.value = t('profile.avatarUploading')
  try {
    const dataUrl = await fileToAvatarDataUrl(file)
    await applyAvatar({ dataUrl })
  } catch (e) {
    avatarTip.value = e.message || 'failed'
    avatarBusy.value = false
  }
}

</script>

<template>
  <div class="profile-hub">
    <div v-if="!auth.isLoggedIn" class="profile-hub__guest">
      <div class="profile-hub__guest-card">
        <div class="profile-hub__guest-icon">👤</div>
        <h2>{{ t('profile.title') }}</h2>
        <p>{{ t('profile.loginHint') }}</p>
        <button class="profile-hub__btn profile-hub__btn--gold" type="button" @click="openLogin('login')">
          {{ t('auth.login') }}
        </button>
        <button class="profile-hub__btn profile-hub__btn--ghost" type="button" @click="openLogin('register')">
          {{ t('auth.register') }}
        </button>
      </div>
    </div>

    <template v-else>
      <header class="profile-hub__head">
        <div class="profile-hub__user">
          <button type="button" class="profile-hub__avatar-wrap" :aria-label="t('profile.changeAvatar')" @click="openAvatarModal">
            <img v-if="avatarSrc" :src="avatarSrc" alt="" class="profile-hub__avatar" />
            <span v-else class="profile-hub__avatar profile-hub__avatar--fallback">{{ avatarLetter }}</span>
            <span class="profile-hub__avatar-edit" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M4 17.5V19a1 1 0 0 0 1 1h1.5M14.5 6.5l3 3M7 18l9.4-9.4a2.1 2.1 0 0 0 0-3L14.4 3.6a2.1 2.1 0 0 0-3 0L2 13v5h5z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
          </button>
          <div class="profile-hub__meta">
            <h1>{{ auth.user?.username }}</h1>
            <button type="button" class="profile-hub__id" @click="copyId">
              ID: {{ auth.user?.id }}
              <svg class="profile-hub__copy" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.7" />
                <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
              </svg>
            </button>
            <p v-if="copyTip" class="profile-hub__copy-tip">{{ copyTip }}</p>
          </div>
        </div>
        <div class="profile-hub__head-actions">
          <button type="button" class="profile-hub__head-btn" @click="go('/settings')">
            <i class="iconfont icon-setting" />
            <span>{{ t('profile.settings') }}</span>
          </button>
          <button type="button" class="profile-hub__head-btn" @click="go('/notices')">
            <i class="iconfont icon-service" />
            <span>{{ t('profile.messages') }}</span>
          </button>
        </div>
      </header>

      <section class="profile-hub__card profile-hub__vip">
        <div class="profile-hub__vip-track">
          <span class="profile-hub__vip-tag">VIP{{ vipLevel }}</span>
          <div class="profile-hub__vip-bar">
            <div class="profile-hub__vip-fill" :style="{ width: `${vipProgress}%` }" />
          </div>
          <span class="profile-hub__vip-tag profile-hub__vip-tag--next">VIP{{ nextVipLevel }}</span>
        </div>
        <div class="profile-hub__vip-row">
          <span class="profile-hub__vip-hint">
            {{ t('profile.pointsToUpgrade', { points: pointsNeeded }) }}
          </span>
          <button type="button" class="profile-hub__link" @click="go('/vip')">
            {{ t('profile.viewRewards') }}
          </button>
        </div>
        <div class="profile-hub__perks">
          <div v-for="item in vipPerks" :key="item.key" class="profile-hub__perk">
            <span class="profile-hub__perk-icon">
              <i class="iconfont" :class="item.iconClass" />
            </span>
            <span>{{ t(`profile.${item.key}`) }}</span>
          </div>
        </div>
      </section>

      <section class="profile-hub__card profile-hub__balance">
        <p class="profile-hub__balance-label">{{ t('profile.accountBalance') }}</p>
        <p v-if="wallet.balanceNotice" class="profile-hub__notice" @click="wallet.clearBalanceNotice()">
          {{ wallet.balanceNotice }}
        </p>
        <div class="profile-hub__balance-main">
          <div>
            <p class="profile-hub__balance-value">
              {{ gameWalletDisplay.toFixed(2) }} {{ unit }}
              <button
                type="button"
                class="profile-hub__refresh"
                :class="{ 'profile-hub__refresh--spinning': wallet.balanceRefreshing }"
                :disabled="wallet.balanceRefreshing"
                :aria-busy="wallet.balanceRefreshing"
                aria-label="refresh"
                @click="refreshBalance"
              >
                <i class="iconfont icon-refresh" :class="{ 'is-spinning': wallet.balanceRefreshing }" />
              </button>
            </p>
            <p v-if="wallet.inPlayBalance >= 1" class="profile-hub__balance-sub">
              {{ usdtToDisplay(wallet.inPlayBalance).toFixed(2) }} {{ t('wallet.inPlayHint') }}
            </p>
          </div>
          <div class="profile-hub__balance-actions">
            <button
              v-for="item in balanceActions"
              :key="item.key"
              type="button"
              class="profile-hub__balance-btn"
              :class="{ 'profile-hub__balance-btn--deposit': item.key === 'deposit' }"
              @click="handleBalanceAction(item)"
            >
              <span class="profile-hub__balance-glyph" aria-hidden="true">
                <svg v-if="item.icon === 'deposit'" viewBox="0 0 24 24" fill="none">
                  <path d="M12 5v10M12 15l-3.5-3.5M12 15l3.5-3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M5 19h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                </svg>
                <svg v-else-if="item.icon === 'withdraw'" viewBox="0 0 24 24" fill="none">
                  <path d="M12 19V9M12 9l-3.5 3.5M12 9l3.5 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M5 5h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none">
                  <path d="M7 8h9.5a3 3 0 0 1 0 6H9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                  <path d="M10 6L7 8l3 2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M17 16H7.5a3 3 0 0 1 0-6H15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                  <path d="M14 18l3-2-3-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <span>{{ t(item.labelKey) }}</span>
            </button>
          </div>
        </div>
      </section>

      <section class="profile-hub__card profile-hub__activity">
        <div class="profile-hub__activity-head">
          <div>
            <h3>{{ t('profile.activityCenter') }}</h3>
            <p>{{ t('profile.activityHint') }}</p>
          </div>
          <button type="button" class="profile-hub__pill" @click="go('/events')">
            {{ t('profile.claimBenefits') }}
          </button>
        </div>
        <div class="profile-hub__grid">
          <button
            v-for="item in activityGrid"
            :key="item.key"
            type="button"
            class="profile-hub__grid-item"
            @click="go(item.route)"
          >
            <span class="profile-hub__grid-icon"><i class="iconfont" :class="item.iconClass" /></span>
            <span>{{ t(item.labelKey) }}</span>
          </button>
        </div>
      </section>

      <section class="profile-hub__utilities" aria-label="utilities">
        <button type="button" class="profile-hub__utility" @click="go('/partnership')">
          <span class="profile-hub__utility-left">
            <span class="profile-hub__utility-icon profile-hub__utility-icon--partner" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M12 20.5s-6.5-4.2-6.5-9.1a4.6 4.6 0 018.2-2.4A4.6 4.6 0 0118.5 11.4c0 4.9-6.5 9.1-6.5 9.1z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                <path d="M12 8.8v5.6M9.2 11.6h5.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            {{ t('profile.partnershipPlan') }}
          </span>
          <span v-if="showPartnershipBadge" class="profile-hub__utility-badge">{{ t('profile.partnershipNew') }}</span>
          <i class="iconfont icon-right profile-hub__utility-arrow" />
        </button>
        <button type="button" class="profile-hub__utility" @click="toggleTheme">
          <span class="profile-hub__utility-left">
            <span class="profile-hub__utility-icon"><i class="iconfont icon-clean" /></span>
            {{ t('profile.switchTheme') }}
          </span>
          <span class="profile-hub__switch" :class="{ 'profile-hub__switch--on': appTheme === 'dark' }" />
        </button>
        <button type="button" class="profile-hub__utility" @click="openLanguagePicker()">
          <span class="profile-hub__utility-left">
            <span class="profile-hub__utility-icon"><i class="iconfont icon-community" /></span>
            {{ t('profile.language') }}
          </span>
          <i class="iconfont icon-right profile-hub__utility-arrow" />
        </button>
        <button type="button" class="profile-hub__utility" @click="openSupport">
          <span class="profile-hub__utility-left">
            <span class="profile-hub__utility-icon"><i class="iconfont icon-service" /></span>
            {{ t('profile.support') }}
          </span>
          <i class="iconfont icon-right profile-hub__utility-arrow" />
        </button>
      </section>

      <button type="button" class="profile-hub__logout" @click="logout">
        {{ t('auth.logout') }}
      </button>
    </template>

    <div v-if="showAvatarModal" class="profile-hub__modal">
      <div class="profile-hub__modal-bg" @click="closeAvatarModal" />
      <div class="profile-hub__modal-panel profile-hub__avatar-panel">
        <h3>{{ t('profile.chooseAvatar') }}</h3>
        <div class="profile-hub__avatar-grid">
          <button
            v-for="item in avatarPresets"
            :key="item"
            type="button"
            class="profile-hub__avatar-option"
            :class="{ 'profile-hub__avatar-option--active': avatarSrc === item }"
            :disabled="avatarBusy"
            @click="pickPreset(item)"
          >
            <img :src="item" alt="" />
          </button>
        </div>
        <input
          ref="avatarInput"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="profile-hub__file"
          @change="onAvatarFile"
        />
        <button
          type="button"
          class="profile-hub__btn profile-hub__btn--gold profile-hub__btn--block"
          :disabled="avatarBusy"
          @click="triggerUpload"
        >
          {{ avatarBusy ? t('profile.avatarUploading') : t('profile.uploadAvatar') }}
        </button>
        <p v-if="avatarTip" class="profile-hub__avatar-tip">{{ avatarTip }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.profile-hub {
  --profile-shell-bg: color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated, #f0f0f0));
  --profile-shell-border: color-mix(in srgb, var(--accent-gold) 30%, var(--border, #e8e8e8));
  --profile-card-shadow: 0 2px 14px rgba(0, 0, 0, 0.05);
  min-height: 100%;
  padding: 12px 12px calc(var(--bottom-nav-h) + 22px);
  background:
    radial-gradient(90% 40% at 0% 0%, color-mix(in srgb, var(--accent-gold) 10%, transparent) 0%, transparent 55%),
    var(--bg-secondary, #f7f7f7);
  box-sizing: border-box;

  &__guest {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 60vh;
  }

  &__guest-card {
    width: 100%;
    max-width: 360px;
    background: var(--bg-card, #fff);
    border-radius: 16px;
    padding: 32px 24px;
    text-align: center;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);

    h2 { font-size: 20px; margin-bottom: 8px; }
    p { color: var(--text-muted, #888); font-size: 14px; margin-bottom: 20px; }
  }

  &__guest-icon {
    width: 64px;
    height: 64px;
    margin: 0 auto 16px;
    border-radius: 50%;
    background: var(--brand-gradient);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
    padding: 14px;
    background:
      linear-gradient(145deg, color-mix(in srgb, var(--accent-gold) 10%, var(--bg-card)) 0%, var(--bg-card, #fff) 55%);
    border: 1px solid var(--profile-shell-border);
    border-radius: 16px;
    box-shadow: var(--profile-card-shadow);
  }

  &__user {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  &__avatar-wrap {
    position: relative;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    padding: 2px;
    background: linear-gradient(135deg, #d4c4f5, var(--accent), #8b6914);
    flex-shrink: 0;
  }

  &__avatar {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid var(--bg-card, #fff);
    display: block;

    &--fallback {
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(160deg, #2a2216, var(--accent));
      color: #fff;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
  }

  &__avatar-edit {
    position: absolute;
    right: -1px;
    bottom: -1px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--bg-card, #fff);
    border: 1px solid rgba(123, 97, 199, 0.45);
    color: var(--accent-gold);
    display: grid;
    place-items: center;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);

    svg { width: 12px; height: 12px; display: block; }
  }

  &__meta {
    min-width: 0;

    h1 {
      font-size: 18px;
      font-weight: 700;
      color: var(--text-primary, #1a1a1a);
      margin-bottom: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__id {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--text-muted, #999);
    padding: 0;
  }

  &__copy {
    width: 14px;
    height: 14px;
    color: var(--text-muted, #aaa);
  }

  &__copy-tip {
    margin-top: 4px;
    font-size: 11px;
    color: #22c55e;
  }

  &__head-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  &__head-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    font-size: 10px;
    font-weight: 600;
    color: var(--text-secondary, #666);
    padding: 8px 8px 7px;
    min-width: 52px;
    border-radius: 14px;
    background: var(--profile-shell-bg);
    border: 1px solid var(--profile-shell-border);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);

    .iconfont {
      font-size: 18px;
      color: var(--accent-gold);
    }
  }

  &__card {
    background: var(--bg-card, #fff);
    border-radius: 16px;
    padding: 14px;
    margin-bottom: 12px;
    border: 1px solid color-mix(in srgb, var(--border, #e8e8e8) 80%, transparent);
    box-shadow: var(--profile-card-shadow);
  }

  &__vip {
    background:
      radial-gradient(110% 70% at 100% 0%, color-mix(in srgb, var(--accent-gold) 18%, transparent) 0%, transparent 52%),
      var(--bg-card, #fff);
    border-color: var(--profile-shell-border);
  }

  &__vip-track {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  &__vip-tag {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.04em;
    color: #8a6508;
    flex-shrink: 0;
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--accent-gradient-vertical);
    box-shadow: 0 1px 4px rgba(123, 97, 199, 0.28);

    &--next {
      color: var(--text-muted, #999);
      background: color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated, #ececec));
      box-shadow: none;
    }
  }

  &__vip-bar {
    flex: 1;
    height: 8px;
    background: color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated, #ececec));
    border-radius: 999px;
    overflow: hidden;
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.08);
  }

  &__vip-fill {
    height: 100%;
    background: var(--brand-gradient);
    border-radius: 999px;
    box-shadow: 0 0 8px rgba(123, 97, 199, 0.35);
    transition: width 0.3s ease;
  }

  &__vip-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
    font-size: 12px;
  }

  &__vip-hint { color: var(--text-muted, #888); }

  &__link {
    color: var(--accent-gold);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  &__perks {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    text-align: center;
  }

  &__perk {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    color: var(--text-secondary, #666);
    line-height: 1.3;
  }

  &__perk-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--profile-shell-bg);
    border: 1px solid var(--profile-shell-border);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);

    .iconfont {
      font-size: 17px;
      line-height: 1;
    }
  }

  &__notice {
    margin: 0 0 10px;
    padding: 8px 10px;
    font-size: 12px;
    color: var(--accent-muted);
    background: color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated, var(--accent-soft-bg-3)));
    border: 1px solid var(--profile-shell-border);
    border-radius: 10px;
    cursor: pointer;
  }

  &__balance-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }

  &__balance-head &__balance-label {
    margin-bottom: 0;
  }

  &__balance-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;

    > div:first-child {
      min-width: 0;
      flex: 1;
    }
  }

  &__balance-label {
    font-size: 12px;
    color: var(--text-muted, #999);
    margin-bottom: 6px;
  }

  &__balance-value {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary, #111);
    line-height: 1.1;
    display: flex;
    align-items: center;
    gap: 6px;
    letter-spacing: -0.02em;
  }

  &__refresh {
    padding: 0;
    font-size: 16px;
    color: var(--text-muted, #bbb);

    .iconfont { font-size: 16px; }

    &--spinning {
      cursor: wait;
      color: var(--accent-gold);
    }

    &:disabled {
      cursor: wait;
      opacity: 0.85;
    }
  }

  &__balance-sub {
    margin-top: 8px;
    font-size: 11px;
    color: var(--text-muted, #aaa);
    line-height: 1.4;
  }

  &__usdt-hint {
    opacity: 0.75;
    margin-left: 4px;
  }

  &__rate-hint {
    opacity: 0.65;
  }

  &__balance-actions {
    display: flex;
    gap: 10px;
    flex-shrink: 0;
  }

  &__balance-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-secondary, #666);
    min-width: 52px;
    cursor: pointer;

    &--deposit {
      color: #15803d;

      .profile-hub__balance-glyph {
        background: linear-gradient(145deg, #34d399 0%, #16a34a 100%);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.35),
          0 3px 10px rgba(22, 163, 74, 0.32);
      }
    }
  }

  &__balance-glyph {
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: var(--accent-gradient-vertical);
    border: none;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.35),
      0 3px 10px rgba(123, 97, 199, 0.32);

    svg {
      width: 20px;
      height: 20px;
      display: block;
    }
  }

  &__activity-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
    padding-bottom: 12px;
    border-bottom: 1px solid color-mix(in srgb, var(--border, #f0f0f0) 88%, transparent);

    h3 {
      font-size: 15px;
      font-weight: 800;
      color: var(--text-primary, #222);
      margin-bottom: 3px;
      letter-spacing: 0.01em;
    }

    p {
      font-size: 12px;
      color: var(--text-muted, #999);
      line-height: 1.35;
    }
  }

  &__pill {
    flex-shrink: 0;
    padding: 8px 12px;
    border-radius: 999px;
    background: var(--accent-gradient-vertical);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgba(123, 97, 199, 0.3);
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px 8px;
  }

  &__grid-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 500;
    color: var(--text-secondary, #555);
    text-align: center;
    line-height: 1.3;
    padding: 0;
  }

  &__grid-icon {
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: var(--profile-shell-bg);
    border: 1px solid var(--profile-shell-border);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);

    .iconfont {
      font-size: 18px;
      line-height: 1;
      color: inherit;
    }
  }

  &__utilities {
    display: flex;
    flex-direction: column;
    margin-bottom: 12px;
    background: var(--bg-card, #fff);
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--border, #e8e8e8) 80%, transparent);
    box-shadow: var(--profile-card-shadow);
  }

  &__utility {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    background: transparent;
    font-size: 14px;
    color: var(--text-primary, #333);
    border-bottom: 1px solid var(--border, #f0f0f0);

    &:last-child {
      border-bottom: none;
    }
  }

  &__utility-left {
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 500;
  }

  &__utility-icon {
    width: 36px;
    height: 36px;
    border-radius: 11px;
    background: var(--profile-shell-bg);
    border: 1px solid var(--profile-shell-border);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);

    .iconfont {
      font-size: 16px;
      line-height: 1;
      color: inherit;
    }

    &--partner svg {
      width: 18px;
      height: 18px;
      display: block;
    }
  }

  &__utility-badge {
    margin-right: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #ff4757;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.35;
    white-space: nowrap;
  }

  &__utility-arrow {
    color: var(--text-muted, #ccc);
    font-size: 14px;
  }

  &__switch {
    width: 44px;
    height: 26px;
    border-radius: 13px;
    background: color-mix(in srgb, var(--text-muted, #999) 35%, var(--bg-elevated, #e2e2e2));
    position: relative;
    transition: background 0.2s;
    flex-shrink: 0;

    &::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      transition: transform 0.2s;
    }

    &--on {
      background: var(--accent-gold);

      &::after { transform: translateX(18px); }
    }
  }

  &__logout {
    width: 100%;
    padding: 14px;
    background: var(--bg-card, #fff);
    border: 1px solid color-mix(in srgb, #d64545 22%, var(--border, #e8e8e8));
    border-radius: 16px;
    color: #e05555;
    font-size: 15px;
    font-weight: 700;
    box-shadow: var(--profile-card-shadow);
  }

  &__btn {
    padding: 12px 20px;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 600;

    &--gold {
      background: var(--accent-gradient-vertical-deep);
      color: #fff;
    }

    &--ghost {
      background: var(--bg-elevated, #f5f5f5);
      color: var(--text-secondary, #666);
      margin-top: 8px;
    }

    &--block { width: 100%; }
  }

  &__modal {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  &__modal-bg {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
  }

  &__modal-panel {
    position: relative;
    width: 100%;
    max-width: 320px;
    background: var(--bg-card, #fff);
    border-radius: 14px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;

    h3 { margin-bottom: 4px; }

    input {
      width: 100%;
      padding: 12px;
      border: 1px solid var(--border, #e8e8e8);
      border-radius: 8px;
    }
  }

  &__transfer-msg {
    margin: 0;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 13px;
    color: #16a34a;
    background: rgba(34, 197, 94, 0.1);

    &--error {
      color: #dc2626;
      background: rgba(239, 68, 68, 0.1);
    }
  }

  &__avatar-panel {
    max-width: 360px;
  }

  &__avatar-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin: 4px 0 16px;
  }

  &__avatar-option {
    aspect-ratio: 1;
    border-radius: 50%;
    padding: 2px;
    border: 2px solid transparent;
    background: transparent;
    overflow: hidden;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    transition: transform 0.15s ease, border-color 0.15s ease;

    img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      display: block;
    }

    &--active {
      border-color: var(--accent-gold);
      box-shadow: 0 0 0 2px rgba(123, 97, 199, 0.25);
    }

    &:active { transform: scale(0.96); }
    &:disabled { opacity: 0.6; }
  }

  &__file {
    display: none;
  }

  &__avatar-tip {
    margin: 8px 0 0;
    text-align: center;
    font-size: 12px;
    color: var(--accent-gold);
  }
}

html[data-theme='dark'] .profile-hub {
  .profile-hub__perk-icon,
  .profile-hub__balance-glyph,
  .profile-hub__grid-icon,
  .profile-hub__utility-icon {
    background: rgba(123, 97, 199, 0.12);
    border-color: rgba(123, 97, 199, 0.28);
  }

  .profile-hub__notice {
    background: rgba(123, 97, 199, 0.12);
    color: #cbb8ff;
  }

  .profile-hub__switch {
    background: #3a3a3a;
  }
}

</style>
