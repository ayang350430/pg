<script setup>
import { computed, ref, watch } from 'vue'
import {
  appToastOpen,
  appToastType,
  appToastTitle,
  appToastMessage,
  closeAppToast,
  pauseAppToastTimer,
  resumeAppToastTimer,
} from '@/composables/useAppToast'

const offsetX = ref(0)
const offsetY = ref(0)
const dragging = ref(false)
let startX = 0
let startY = 0
let startT = 0

watch(appToastOpen, (open) => {
  if (open) {
    offsetX.value = 0
    offsetY.value = 0
    dragging.value = false
  }
})

const bannerStyle = computed(() => ({
  transform: `translate3d(${offsetX.value}px, ${offsetY.value}px, 0)`,
  opacity: opacityForOffset(),
  transition: dragging.value ? 'none' : 'transform 0.22s ease, opacity 0.22s ease',
}))

function opacityForOffset() {
  const up = Math.max(0, -offsetY.value)
  const side = Math.abs(offsetX.value)
  const fade = Math.max(up / 90, side / 140)
  return Math.max(0.25, 1 - fade * 0.75)
}

function onPointerStart(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.currentTarget.setPointerCapture?.(e.pointerId)
  startX = e.clientX
  startY = e.clientY
  startT = Date.now()
  dragging.value = true
  pauseAppToastTimer()
}

function onPointerMove(e) {
  if (!dragging.value) return
  offsetX.value = e.clientX - startX
  offsetY.value = Math.min(16, e.clientY - startY)
}

function onPointerEnd() {
  if (!dragging.value) return
  dragging.value = false
  const dx = offsetX.value
  const dy = offsetY.value
  const dt = Math.max(16, Date.now() - startT)
  const dismissUp = dy < -36 || dy / dt < -0.55
  const dismissSide = Math.abs(dx) > 72 || Math.abs(dx) / dt > 0.7
  if (dismissUp || dismissSide) {
    offsetY.value = dismissUp ? dy - 80 : dy
    offsetX.value = dismissSide ? dx + Math.sign(dx) * 80 : dx
    closeAppToast()
    return
  }
  offsetX.value = 0
  offsetY.value = 0
  resumeAppToastTimer()
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="appToastOpen"
      class="app-toast"
      :class="`app-toast--${appToastType}`"
      role="status"
      :style="bannerStyle"
      @click="closeAppToast"
      @pointerdown="onPointerStart"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
    >
      <span class="app-toast__bar" aria-hidden="true" />
      <div class="app-toast__icon" aria-hidden="true">
        <svg v-if="appToastType === 'success'" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="12" fill="currentColor" />
          <path d="M7 12.5l3.2 3.2L17 8.8" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <svg v-else-if="appToastType === 'error'" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="12" fill="currentColor" />
          <path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2" stroke-linecap="round" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="12" fill="currentColor" />
          <path d="M12 7v7M12 17.5h.01" stroke="#fff" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>
      <div class="app-toast__body">
        <strong v-if="appToastTitle" class="app-toast__title">{{ appToastTitle }}</strong>
        <p v-if="appToastMessage" class="app-toast__msg">{{ appToastMessage }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.app-toast {
  position: fixed;
  top: calc(10px + env(safe-area-inset-top, 0px));
  left: 12px;
  right: 12px;
  z-index: 20000;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  max-width: 420px;
  margin: 0 auto;
  padding: 14px 14px 12px;
  border-radius: 16px;
  background: rgba(32, 32, 36, 0.92);
  color: #fff;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  touch-action: none;
  user-select: none;
  cursor: grab;

  &--success {
    .app-toast__icon { color: #22c55e; }
  }

  &--error {
    .app-toast__icon { color: #ef4444; }
  }

  &--info {
    .app-toast__icon { color: #60a5fa; }
  }

  &__bar {
    position: absolute;
    top: 6px;
    left: 50%;
    width: 36px;
    height: 4px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.28);
    transform: translateX(-50%);
  }

  &__icon {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    margin-top: 4px;

    svg {
      display: block;
      width: 28px;
      height: 28px;
    }
  }

  &__body {
    min-width: 0;
    flex: 1;
    padding-top: 2px;
  }

  &__title {
    display: block;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.3;
  }

  &__msg {
    margin: 3px 0 0;
    font-size: 13px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.82);
    word-break: break-word;
  }
}
</style>
