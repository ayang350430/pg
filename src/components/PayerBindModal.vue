<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import api from '@/api'

const props = defineProps({
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'saved'])

const { t } = useI18n()
const auth = useAuthStore()
const firstName = ref('')
const lastName = ref('')
const phone = ref('')
const error = ref('')
const loading = ref(false)

function fillFromUser() {
  const user = auth.user || {}
  firstName.value = String(user.payerFirstName || '').trim()
  lastName.value = String(user.payerLastName || '').trim()
  phone.value = String(user.phone || user.payerPhone || '').trim()
}

watch(() => props.open, (open) => {
  if (open) {
    error.value = ''
    fillFromUser()
  }
}, { immediate: true })

async function save() {
  error.value = ''
  if (!String(firstName.value || '').trim() || !String(lastName.value || '').trim()) {
    error.value = t('auth.nameRequired')
    return
  }
  const digits = String(phone.value || '').replace(/\D/g, '')
  if (digits.length < 8) {
    error.value = t('auth.phoneRequired')
    return
  }
  loading.value = true
  try {
    const res = await api.updateContact({
      phone: phone.value.trim(),
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
    })
    if (res.data) {
      auth.user = res.data
      localStorage.setItem('pg_user', JSON.stringify(res.data))
    }
    emit('saved')
  } catch (e) {
    error.value = e.message || t('common.error')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="payer-bind" @click.self="emit('close')">
      <div class="payer-bind__panel" role="dialog" aria-modal="true">
        <button type="button" class="payer-bind__close" :aria-label="t('common.close')" @click="emit('close')">×</button>
        <h2 class="payer-bind__title">{{ t('depositPage.bindTitle') }}</h2>
        <p class="payer-bind__hint">{{ t('depositPage.bindHint') }}</p>

        <label class="payer-bind__field">
          <span>{{ t('auth.firstName') }}</span>
          <input v-model="firstName" type="text" required autocomplete="given-name" />
        </label>
        <label class="payer-bind__field">
          <span>{{ t('auth.lastName') }}</span>
          <input v-model="lastName" type="text" required autocomplete="family-name" />
        </label>
        <label class="payer-bind__field">
          <span>{{ t('auth.phone') }}</span>
          <input v-model="phone" type="tel" required autocomplete="tel" :placeholder="t('auth.phonePlaceholder')" />
        </label>

        <p v-if="error" class="payer-bind__err">{{ error }}</p>
        <button class="payer-bind__btn" type="button" :disabled="loading" @click="save">
          {{ loading ? t('common.loading') : t('depositPage.bindSave') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.payer-bind {
  position: fixed;
  inset: 0;
  z-index: 13000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);

  &__panel {
    position: relative;
    width: min(100%, 380px);
    padding: 22px 18px 18px;
    border-radius: 16px;
    background: var(--bg-card, #fff);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
  }

  &__close {
    position: absolute;
    top: 8px;
    right: 10px;
    border: 0;
    background: transparent;
    color: var(--text-muted, #888);
    font-size: 26px;
    line-height: 1;
    cursor: pointer;
  }

  &__title {
    margin: 0 8px 8px 0;
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
  }

  &__hint {
    margin: 0 0 14px;
    font-size: 13px;
    line-height: 1.45;
    color: var(--text-secondary, #666);
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 10px;
    font-size: 12px;
    color: var(--text-muted);

    input {
      height: 44px;
      border: 1px solid var(--border, #e5e5e5);
      border-radius: 10px;
      padding: 0 12px;
      font-size: 16px;
      background: var(--bg-input, #fff);
      color: var(--text-primary);
    }
  }

  &__err {
    margin: 0 0 10px;
    font-size: 13px;
    color: #dc2626;
  }

  &__btn {
    width: 100%;
    height: 46px;
    border: 0;
    border-radius: 12px;
    background: var(--accent, #7c3aed);
    color: #fff;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;

    &:disabled {
      opacity: 0.65;
    }
  }
}
</style>
