<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import { useSupportStore } from '@/stores/supportConfig'
import { openCustomerSupport } from '@/composables/useSupport'

const POS_KEY = 'pg_support_float_pos'
const STORAGE_KEY = 'pg_support_float_dismissed'
const DRAG_THRESHOLD = 8

const { t } = useI18n()
const support = useSupportStore()
const { isActive } = storeToRefs(support)

const rootRef = ref(null)
const dismissed = ref(false)
const pos = ref(null)
const dragging = ref(false)

let pointerId = null
let start = null

const visible = computed(() => isActive.value && !dismissed.value)

const floatStyle = computed(() => {
  if (!pos.value) return {}
  return {
    left: `${pos.value.x}px`,
    top: `${pos.value.y}px`,
    right: 'auto',
    bottom: 'auto',
  }
})

function clamp(n, min, max) {
  return Math.min(Math.max(n, min), max)
}

function bounds() {
  const el = rootRef.value
  const w = el?.offsetWidth || 64
  const h = el?.offsetHeight || 84
  const nav = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-nav-h')) || 56
  const safeBottom = nav + 8 + (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('env(safe-area-inset-bottom)')) || 0)
  return {
    minX: 8,
    minY: 8,
    maxX: Math.max(8, window.innerWidth - w - 8),
    maxY: Math.max(8, window.innerHeight - h - safeBottom),
  }
}

function defaultPos() {
  const el = rootRef.value
  if (!el) return null
  const rect = el.getBoundingClientRect()
  return { x: rect.left, y: rect.top }
}

function loadPos() {
  try {
    const raw = localStorage.getItem(POS_KEY)
    if (!raw) return
    const saved = JSON.parse(raw)
    if (typeof saved?.x === 'number' && typeof saved?.y === 'number') {
      const b = bounds()
      pos.value = {
        x: clamp(saved.x, b.minX, b.maxX),
        y: clamp(saved.y, b.minY, b.maxY),
      }
    }
  } catch {
    /* ignore */
  }
}

function savePos() {
  if (!pos.value) return
  localStorage.setItem(POS_KEY, JSON.stringify(pos.value))
}

onMounted(() => {
  dismissed.value = sessionStorage.getItem(STORAGE_KEY) === '1'
  requestAnimationFrame(loadPos)
})

// 关闭悬浮窗
function dismiss() {
  dismissed.value = true
  sessionStorage.setItem(STORAGE_KEY, '1')
}

// 打开客服支持
function open() {
  openCustomerSupport()
}

function onPointerDown(e) {
  if (e.button !== undefined && e.button !== 0) return
  if (e.target.closest('.support-float__close')) return

  const el = rootRef.value
  if (!el) return

  if (!pos.value) pos.value = defaultPos()

  pointerId = e.pointerId
  dragging.value = false
  start = {
    x: e.clientX,
    y: e.clientY,
    left: pos.value.x,
    top: pos.value.y,
  }
  el.setPointerCapture(pointerId)
}

function onPointerMove(e) {
  if (pointerId == null || e.pointerId !== pointerId || !start) return

  const dx = e.clientX - start.x
  const dy = e.clientY - start.y
  if (!dragging.value && Math.hypot(dx, dy) < DRAG_THRESHOLD) return

  dragging.value = true
  if (e.cancelable) e.preventDefault()

  const b = bounds()
  pos.value = {
    x: clamp(start.left + dx, b.minX, b.maxX),
    y: clamp(start.top + dy, b.minY, b.maxY),
  }
}

function onPointerUp(e) {
  if (pointerId == null || e.pointerId !== pointerId) return

  rootRef.value?.releasePointerCapture(pointerId)

  if (dragging.value) {
    savePos()
  } else if (!e.target.closest('.support-float__close')) {
    open()
  }

  pointerId = null
  start = null
  dragging.value = false
}

function onPointerCancel(e) {
  if (pointerId == null || e.pointerId !== pointerId) return
  rootRef.value?.releasePointerCapture(pointerId)
  if (dragging.value) savePos()
  pointerId = null
  start = null
  dragging.value = false
}
</script>

<template>
  <div
    v-if="visible"
    ref="rootRef"
    class="support-float"
    :class="{ 'support-float--dragging': dragging }"
    :style="floatStyle"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
  >
    <button
      type="button"
      class="support-float__close"
      :aria-label="t('common.close')"
      @click.stop="dismiss"
      @pointerdown.stop
    >
      ×
    </button>
    <div class="support-float__main">
      <span class="support-float__icon-wrap" aria-hidden="true">
        <svg class="support-float__icon" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="tg-float-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stop-color="#37aee2" />
              <stop offset="100%" stop-color="#1e96c8" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="24" fill="url(#tg-float-grad)" />
          <path
            fill="#fff"
            d="M33.95 15.03l-3.76 17.72c-.28 1.26-1.03 1.57-2.09.98l-5.78-4.26-2.79 2.69c-.31.31-.57.57-1.17.57l.41-5.83 10.68-9.63c.47-.42-.1-.65-.72-.24l-13.2 8.31-5.69-1.77c-1.24-.38-1.26-1.24.26-1.83l21.33-8.14c1.03-.38 1.93.24 1.59 1.93z"
          />
        </svg>
      </span>
      <span class="support-float__label">{{ t('supportWidget.tgBot') }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.support-float {
  position: fixed;
  z-index: 90;
  width: 64px;
  right: max(10px, env(safe-area-inset-right, 0px));
  bottom: calc(var(--bottom-nav-h, 56px) + 10px + env(safe-area-inset-bottom, 0px));
  touch-action: none;
  user-select: none;
  cursor: grab;

  @media (min-width: 768px) {
    right: max(10px, calc((100vw - 480px) / 2 + 10px));
  }

  &--dragging {
    cursor: grabbing;
    z-index: 95;
  }

  &__close {
    position: absolute;
    top: -10px;
    right: 2px;
    z-index: 2;
    width: 20px;
    height: 20px;
    border: 1px solid var(--border, rgba(0, 0, 0, 0.1));
    border-radius: 50%;
    background: var(--bg-card, #fff);
    color: var(--text-muted, #666);
    font-size: 13px;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
    touch-action: manipulation;
  }

  &__main {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 100%;
    pointer-events: none;
  }

  &__icon-wrap {
    width: 56px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    overflow: hidden;
    background: #29a9eb;
    box-shadow: 0 4px 14px rgba(30, 150, 200, 0.38);
    animation: support-pulse 2.4s ease-in-out infinite;
    pointer-events: none;
  }

  &__icon {
    width: 56px;
    height: 56px;
    display: block;
    pointer-events: none;
    -webkit-user-drag: none;
  }

  &__label {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-primary, #333);
    line-height: 1.2;
    text-align: center;
    white-space: nowrap;
    pointer-events: none;
    text-shadow: 0 1px 2px rgba(255, 255, 255, 0.8);
  }
}

@keyframes support-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.05);
  }
}
</style>
