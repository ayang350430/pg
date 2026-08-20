<script setup>
import { computed, onMounted } from 'vue'
import { useGameCurrencyStore } from '@/stores/gameCurrency'

const props = defineProps({
  compact: { type: Boolean, default: false },
  /** cards | compact | bar | inline */
  variant: { type: String, default: 'cards' },
})

const gameCurrencyStore = useGameCurrencyStore()

const uiVariant = computed(() => {
  if (props.variant && props.variant !== 'cards') return props.variant
  return props.compact ? 'compact' : 'cards'
})

const activeLine = computed(() => (
  gameCurrencyStore.lines.find((l) => l.code === gameCurrencyStore.gameCurrency)
  || gameCurrencyStore.activeLine
))

onMounted(() => {
  if (!gameCurrencyStore.lines.length) gameCurrencyStore.fetchLines()
})

async function pick(code) {
  if (code === gameCurrencyStore.gameCurrency || gameCurrencyStore.loading) return
  await gameCurrencyStore.setCurrency(code)
}
</script>

<template>
  <div
    class="game-currency-picker"
    :class="[
      `game-currency-picker--${uiVariant}`,
      { 'game-currency-picker--loading': gameCurrencyStore.loading },
    ]"
  >
    <template v-if="uiVariant === 'bar'">
      <div class="game-currency-picker__row">
        <span class="game-currency-picker__label">
          <svg class="game-currency-picker__label-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" />
            <path d="M3 12h18M12 3c2.5 2.8 2.5 15.2 0 18M12 3c-2.5 2.8-2.5 15.2 0 18" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          游戏线路
        </span>
        <div class="game-currency-picker__seg" role="tablist" aria-label="游戏线路">
          <button
            v-for="line in gameCurrencyStore.lines"
            :key="line.code"
            type="button"
            role="tab"
            class="game-currency-picker__seg-btn"
            :class="{ 'game-currency-picker__seg-btn--active': gameCurrencyStore.gameCurrency === line.code }"
            :aria-selected="gameCurrencyStore.gameCurrency === line.code"
            :disabled="gameCurrencyStore.loading"
            @click="pick(line.code)"
          >
            {{ line.code }}
          </button>
        </div>
      </div>
      <p v-if="activeLine" class="game-currency-picker__rate-hint">
        1 USDT ≈ {{ activeLine.usdtRate }} {{ activeLine.code }}
        <span class="game-currency-picker__rate-label">· {{ activeLine.label }}</span>
      </p>
    </template>

    <template v-else-if="uiVariant === 'inline'">
      <div class="game-currency-picker__seg game-currency-picker__seg--inline" role="tablist" aria-label="游戏线路">
        <button
          v-for="line in gameCurrencyStore.lines"
          :key="line.code"
          type="button"
          role="tab"
          class="game-currency-picker__seg-btn"
          :class="{ 'game-currency-picker__seg-btn--active': gameCurrencyStore.gameCurrency === line.code }"
          :aria-selected="gameCurrencyStore.gameCurrency === line.code"
          :disabled="gameCurrencyStore.loading"
          @click="pick(line.code)"
        >
          {{ line.code }}
        </button>
      </div>
    </template>

    <template v-else>
      <button
        v-for="line in gameCurrencyStore.lines"
        :key="line.code"
        type="button"
        class="game-currency-picker__btn"
        :class="{ 'game-currency-picker__btn--active': gameCurrencyStore.gameCurrency === line.code }"
        :disabled="gameCurrencyStore.loading"
        @click="pick(line.code)"
      >
        <span class="game-currency-picker__code">{{ line.code }}</span>
        <span v-if="uiVariant !== 'compact'" class="game-currency-picker__label-text">{{ line.label }}</span>
        <span v-if="uiVariant !== 'compact'" class="game-currency-picker__rate">1 USDT = {{ line.usdtRate }} {{ line.code }}</span>
      </button>
    </template>
  </div>
</template>

<style scoped lang="scss">
.game-currency-picker {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;

  &--loading {
    opacity: 0.72;
    pointer-events: none;
  }

  &__btn {
    flex: 1;
    min-width: 88px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.04);
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;

    &--active {
      border-color: var(--accent-hover);
      background: linear-gradient(180deg, rgba(245, 208, 96, 0.18) 0%, rgba(123, 97, 199, 0.1) 100%);
      box-shadow: 0 2px 8px rgba(123, 97, 199, 0.15);
    }

    &:disabled {
      opacity: 0.6;
      cursor: wait;
    }
  }

  &__code {
    display: block;
    font-weight: 700;
    font-size: 14px;
  }

  &__label-text {
    display: block;
    font-size: 12px;
    opacity: 0.85;
    margin-top: 2px;
  }

  &__rate {
    display: block;
    font-size: 11px;
    opacity: 0.65;
    margin-top: 4px;
  }

  &--compact {
    gap: 6px;
  }

  &--compact &__btn {
    min-width: 64px;
    padding: 8px 10px;
    text-align: center;
  }

  &--compact &__code {
    font-size: 13px;
  }

  &--bar {
    flex-direction: column;
    gap: 6px;
    flex-wrap: nowrap;
    width: 100%;
  }

  &--bar &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &--bar &__label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted, #888);
    letter-spacing: 0.02em;
  }

  &--bar &__label-icon {
    width: 14px;
    height: 14px;
    color: var(--accent);
    flex-shrink: 0;
  }

  &--bar &__seg {
    display: flex;
    flex: 1;
    max-width: 210px;
    padding: 3px;
    border-radius: 999px;
    background: var(--bg-card, #fff);
    border: 1px solid var(--border, rgba(0, 0, 0, 0.08));
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
  }

  &--bar &__seg-btn {
    flex: 1;
    min-width: 0;
    padding: 7px 0;
    border: none;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    background: transparent;
    color: var(--text-muted, #888);
    cursor: pointer;
    transition: color 0.2s, background 0.2s, box-shadow 0.2s;

    &--active {
      color: #fff;
      background: var(--accent-gradient-vertical);
      box-shadow: 0 2px 6px rgba(123, 97, 199, 0.28);
    }

    &:disabled {
      cursor: wait;
    }
  }

  &--bar &__rate-hint {
    margin: 0;
    padding-left: 19px;
    font-size: 11px;
    line-height: 1.3;
    color: var(--text-muted, #999);
  }

  &--bar &__rate-label {
    opacity: 0.85;
  }

  &--inline {
    flex-shrink: 0;
    flex-wrap: nowrap;
  }

  &--inline &__seg--inline {
    display: flex;
    flex-shrink: 0;
    width: auto;
    max-width: none;
    min-height: 40px;
    align-items: center;
    padding: 3px;
    border-radius: 20px;
    background: var(--bg-card, #fff);
    border: 1px solid var(--border, rgba(0, 0, 0, 0.08));
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
  }

  &--inline &__seg-btn {
    flex: 0 0 auto;
    min-width: 38px;
    padding: 0 10px;
    height: 32px;
    border: none;
    border-radius: 16px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.03em;
    background: transparent;
    color: var(--text-muted, #888);
    cursor: pointer;
    transition: color 0.2s, background 0.2s, box-shadow 0.2s;

    &--active {
      color: #fff;
      background: var(--accent-gradient-vertical);
      box-shadow: 0 2px 6px rgba(123, 97, 199, 0.28);
    }

    &:disabled {
      cursor: wait;
    }
  }
}
</style>
