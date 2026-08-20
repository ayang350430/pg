<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useWalletStore } from '@/stores'
import PageNavbar from '@/components/PageNavbar.vue'

const router = useRouter()
const { t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()

const usdtAddress = ref('')
const message = ref('')
const loading = ref(false)

const isBound = computed(() => Boolean(auth.user?.usdtBound && auth.user?.usdtAddress))

onMounted(() => {
  if (auth.user?.usdtAddress) usdtAddress.value = auth.user.usdtAddress
})

async function submit() {
  loading.value = true
  message.value = ''
  try {
    const res = await wallet.bindUsdt(usdtAddress.value.trim())
    auth.user = res.data
    message.value = t('common.success')
    setTimeout(() => router.back(), 1000)
  } catch (e) {
    message.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="wallet-hub">
    <PageNavbar :title="t('profile.bindUsdt')" />

    <div class="wallet-hub__inner">
      <section class="wallet-hub__hero">
        <div class="wallet-hub__hero-icon" aria-hidden="true">₮</div>
        <p class="wallet-hub__hero-label">{{ t('wallet.usdtNetwork') }}</p>
        <p class="wallet-hub__hero-amount">
          TRC20
          <small>USDT</small>
        </p>
        <p class="wallet-hub__hero-sub">
          {{ isBound ? t('wallet.usdtBound') : t('wallet.withdrawHint') }}
        </p>
      </section>

      <section class="wallet-hub__panel">
        <header class="wallet-hub__panel-head">
          <h3>{{ t('profile.bindUsdt') }}</h3>
          <p>{{ t('wallet.withdrawHint') }}</p>
        </header>

        <p class="wallet-hub__notice">
          {{ t('wallet.withdrawPreciseNote') }}
        </p>

        <label class="wallet-hub__field">
          <span>{{ t('wallet.usdtReceiveAddress') }}</span>
          <input
            v-model="usdtAddress"
            class="wallet-hub__input"
            type="text"
            autocomplete="off"
            spellcheck="false"
            :placeholder="t('wallet.usdtAddressPlaceholder')"
            required
          />
        </label>

        <div v-if="isBound" class="wallet-hub__bound">
          <span class="wallet-hub__bound-label">{{ t('wallet.currentAddress') }}</span>
          <code>{{ auth.user.usdtAddress }}</code>
        </div>

        <button
          type="button"
          class="wallet-hub__submit"
          :disabled="loading || !usdtAddress.trim()"
          @click="submit"
        >
          {{ loading ? t('common.loading') : t('common.confirm') }}
        </button>
      </section>

      <p v-if="message" class="toast">{{ message }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.wallet-hub {
  min-height: 100%;
  padding-bottom: calc(var(--bottom-nav-h) + 20px);
  background: var(--bg-secondary);

  &__inner {
    padding: 0 14px;
  }

  &__hero {
    margin: 12px 0 14px;
    padding: 20px 16px;
    border-radius: 16px;
    text-align: center;
    background: linear-gradient(145deg, var(--accent-soft-bg-3) 0%, #fff 45%, #fff 100%);
    border: 1px solid rgba(212, 168, 75, 0.25);
    box-shadow: 0 4px 18px rgba(212, 168, 75, 0.12);
  }

  &__hero-icon {
    width: 48px;
    height: 48px;
    margin: 0 auto 10px;
    border-radius: 50%;
    background: linear-gradient(180deg, var(--accent-soft-bg-3), var(--accent-soft-bg-2));
    border: 1px solid #d4c4f5;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    font-weight: 700;
    color: var(--accent-muted);
  }

  &__hero-label {
    font-size: 12px;
    color: var(--text-muted);
    margin-bottom: 6px;
  }

  &__hero-amount {
    font-size: 28px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1.1;

    small {
      font-size: 14px;
      font-weight: 600;
      color: var(--accent-muted);
      margin-left: 4px;
    }
  }

  &__hero-sub {
    margin-top: 8px;
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.45;
  }

  &__panel {
    background: var(--bg-card);
    border-radius: 16px;
    padding: 16px;
    border: 1px solid var(--border);
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__panel-head {
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
    background: linear-gradient(90deg, rgba(212, 168, 75, 0.1), transparent 70%);
    margin: -16px -16px 0;
    padding: 16px;
    border-radius: 16px 16px 0 0;

    h3 {
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 4px;
    }

    p {
      font-size: 12px;
      color: var(--text-muted);
      line-height: 1.45;
    }
  }

  &__notice {
    font-size: 12px;
    line-height: 1.45;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(212, 168, 75, 0.1);
    border: 1px dashed rgba(212, 168, 75, 0.45);
    color: #9a7209;
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  &__input {
    width: 100%;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 500;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

    &::placeholder {
      color: var(--text-muted);
      font-weight: 400;
      font-family: inherit;
    }

    &:focus {
      outline: none;
      border-color: var(--accent-hover);
      box-shadow: 0 0 0 2px rgba(212, 168, 75, 0.15);
    }
  }

  &__bound {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: 10px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
  }

  &__bound-label {
    font-size: 11px;
    color: var(--text-muted);
  }

  &__bound code {
    font-size: 11px;
    word-break: break-all;
    color: #2563eb;
    line-height: 1.5;
  }

  &__submit {
    width: 100%;
    padding: 14px 20px;
    border-radius: 12px;
    border: none;
    font-size: 15px;
    font-weight: 700;
    color: #fff;
    background: var(--accent-gradient-vertical-deep);
    box-shadow: 0 4px 14px rgba(212, 168, 75, 0.35);
    transition: filter 0.2s, transform 0.2s;

    &:hover:not(:disabled) {
      filter: brightness(1.05);
    }

    &:active:not(:disabled) {
      transform: scale(0.99);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
      box-shadow: none;
    }
  }
}
</style>
