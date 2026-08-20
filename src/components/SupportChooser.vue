<script setup>
import { useI18n } from 'vue-i18n'
import { useSupportStore } from '@/stores/supportConfig'
import { useSupportUi, openTelegramSupport, openOnlineSupport } from '@/composables/useSupport'

const { t } = useI18n()
const support = useSupportStore()
const { chooserOpen } = useSupportUi()

function close() {
  chooserOpen.value = false
}
</script>

<template>
  <Teleport to="body">
    <div v-if="chooserOpen" class="support-chooser" @click.self="close">
      <div class="support-chooser__sheet" role="dialog" aria-modal="true">
        <header class="support-chooser__head">
          <h3>{{ t('supportWidget.chooseTitle') }}</h3>
          <button type="button" class="support-chooser__x" :aria-label="t('common.close')" @click="close">×</button>
        </header>
        <p class="support-chooser__hint">{{ t('supportWidget.chooseHint') }}</p>
        <div class="support-chooser__opts">
          <button
            v-if="support.telegramEnabled"
            type="button"
            class="support-chooser__opt support-chooser__opt--tg"
            @click="openTelegramSupport"
          >
            <span class="support-chooser__icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                <circle cx="24" cy="24" r="24" fill="#29a9eb" />
                <path
                  fill="#fff"
                  d="M33.95 15.03l-3.76 17.72c-.28 1.26-1.03 1.57-2.09.98l-5.78-4.26-2.79 2.69c-.31.31-.57.57-1.17.57l.41-5.83 10.68-9.63c.47-.42-.1-.65-.72-.24l-13.2 8.31-5.69-1.77c-1.24-.38-1.26-1.24.26-1.83l21.33-8.14c1.03-.38 1.93.24 1.59 1.93z"
                />
              </svg>
            </span>
            <span class="support-chooser__text">
              <strong>{{ t('supportWidget.telegram') }}</strong>
              <small>{{ t('supportWidget.telegramDesc') }}</small>
            </span>
          </button>
          <button
            v-if="support.onlineChatEnabled"
            type="button"
            class="support-chooser__opt support-chooser__opt--online"
            @click="openOnlineSupport"
          >
            <span class="support-chooser__icon support-chooser__icon--online" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2">
                <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
              </svg>
            </span>
            <span class="support-chooser__text">
              <strong>{{ t('supportWidget.online') }}</strong>
              <small>{{ t('supportWidget.onlineDesc') }}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.support-chooser {
  position: fixed;
  inset: 0;
  z-index: 220;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px;
  padding-bottom: max(12px, env(safe-area-inset-bottom));

  &__sheet {
    width: min(420px, 100%);
    background: var(--bg-card, #fff);
    border-radius: 18px 18px 14px 14px;
    padding: 16px 16px 18px;
    box-shadow: 0 -8px 32px rgba(0, 0, 0, 0.18);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary, #1a1a1a);
    }
  }

  &__x {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 50%;
    background: var(--bg-muted, #f3f4f6);
    color: var(--text-muted, #666);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  &__hint {
    margin: 6px 0 14px;
    font-size: 12px;
    color: var(--text-muted, #888);
  }

  &__opts {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__opt {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--border, rgba(0, 0, 0, 0.08));
    border-radius: 14px;
    background: var(--bg-page, #fafafa);
    text-align: left;
    cursor: pointer;
    transition: transform 0.12s ease, border-color 0.12s ease;

    &:active {
      transform: scale(0.98);
    }

    &--tg:hover {
      border-color: #29a9eb;
    }

    &--online:hover {
      border-color: #16a34a;
    }
  }

  &__icon {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;

    svg {
      width: 44px;
      height: 44px;
    }

    &--online {
      border-radius: 50%;
      background: linear-gradient(145deg, #22c55e, #15803d);

      svg {
        width: 22px;
        height: 22px;
      }
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    strong {
      font-size: 14px;
      color: var(--text-primary, #111);
    }

    small {
      font-size: 12px;
      color: var(--text-muted, #777);
    }
  }
}
</style>
