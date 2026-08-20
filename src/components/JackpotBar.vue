<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDragScroll } from '@/composables/useDragScroll'
import OdometerDigit from './OdometerDigit.vue'

defineProps({
  inline: { type: Boolean, default: false },
})

const { t } = useI18n()
const digitsRef = ref(null)
useDragScroll(digitsRef)

const BASE = 60_516_563
const amount = ref(BASE)

let timer = null

const digitGroups = computed(() => {
  return Math.floor(amount.value)
    .toLocaleString('en-US')
    .split(',')
    .map((part, gi) => ({
      key: `g-${gi}`,
      digits: part.split('').map((ch, di) => ({
        key: `d-${gi}-${di}`,
        value: Number(ch),
      })),
    }))
})

function tick() {
  amount.value += Math.floor(Math.random() * 50) + 5
}

onMounted(() => {
  const start = BASE - 500
  amount.value = start
  setTimeout(() => {
    amount.value = BASE
    timer = setInterval(tick, 1200 + Math.random() * 400)
  }, 300)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="jackpot-bar" :class="{ 'jackpot-bar--inline': inline }">
    <span class="jackpot-bar__label">{{ t('home.jackpot.label') }}</span>
    <div ref="digitsRef" class="jackpot-bar__digits-wrap">
      <div class="jackpot-bar__digits" aria-live="polite">
        <template v-for="(group, gi) in digitGroups" :key="group.key">
          <span v-if="gi > 0" class="jackpot-bar__comma">,</span>
          <span class="jackpot-bar__group">
            <OdometerDigit
              v-for="digit in group.digits"
              :key="digit.key"
              :value="digit.value"
            />
          </span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.jackpot-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0 8px;
  background: transparent;

  &__label {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 800;
    color: var(--accent);
    white-space: nowrap;
  }

  &__digits-wrap {
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
    cursor: grab;
    user-select: none;
    touch-action: pan-x;
    -webkit-overflow-scrolling: touch;

    &::-webkit-scrollbar {
      display: none;
    }

    &.is-drag-scroll {
      cursor: grabbing;
    }
  }

  &__digits {
    display: inline-flex;
    align-items: center;
    min-width: min-content;
  }

  &__group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  &__comma {
    flex-shrink: 0;
    font-size: 14px;
    font-weight: 700;
    color: #e74c3c;
    padding: 0 2px;
    line-height: 28px;
  }

  &--inline {
    padding: 0;
    gap: 4px;
    flex-shrink: 1;
    min-width: 0;

    .jackpot-bar__label {
      font-size: 10px;
      font-weight: 800;
      padding: 3px 7px;
      border-radius: 999px;
      background: linear-gradient(180deg, rgba(245, 208, 96, 0.28), rgba(232, 160, 32, 0.14));
      color: var(--accent-muted);
      border: 1px solid rgba(123, 97, 199, 0.22);
    }

    .jackpot-bar__comma {
      font-size: 11px;
      line-height: 28px;
    }

    :deep(.odometer-digit) {
      border-color: rgba(123, 97, 199, 0.3);
      background: linear-gradient(180deg, #fff 0%, var(--accent-soft-bg-2) 100%);
      box-shadow: 0 1px 2px rgba(184, 134, 11, 0.12);
    }
  }
}
</style>
