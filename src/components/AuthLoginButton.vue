<script setup>
defineProps({
  loading: { type: Boolean, default: false },
  label: { type: String, required: true },
})
</script>

<template>
  <button class="auth-panel__submit" type="submit" :disabled="loading">
    <span class="auth-panel__submit-text">{{ label }}</span>
  </button>
</template>

<style scoped lang="scss">
.auth-panel__submit {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 52px;
  margin-top: 6px;
  padding: 0 10px;
  border: none;
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  background: var(--accent-gradient-vertical);
  box-shadow: 0 4px 14px var(--accent-shadow);
  transition: opacity 0.2s, transform 0.15s;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  &-text {
    position: relative;
    z-index: 1;
    padding: 0 20px;
    font-size: 16px;
    font-weight: 700;
    color: #fff;
    letter-spacing: 0.12em;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
  }
}
</style>
