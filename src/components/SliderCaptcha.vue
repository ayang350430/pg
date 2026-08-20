<script setup>
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'success'])

const { t } = useI18n()

const CANVAS_W = 300
const CANVAS_H = 150
const PIECE = 44
const KNOB_SIZE = 44
const TOLERANCE = 8

const bgCanvas = ref(null)
const pieceCanvas = ref(null)
const trackRef = ref(null)
const knobRef = ref(null)
const pieceWrapRef = ref(null)
const fillRef = ref(null)

const verified = ref(false)
const failMsg = ref(false)
const imageReady = ref(false)
const draggingUi = ref(false)
const showHint = ref(true)

/** 拼图目标位置（仅校验用，不参与拖动渲染） */
let targetX = 0
let pieceY = 0
let trackWidth = CANVAS_W
let dragging = false
let pointerId = null
/** 拖动位移缓存，避免 Vue 响应式逐帧更新 */
let dragX = 0
let rafId = 0
let sourceCanvas = null

const bgGradients = [
  ['#1e3a5f', '#2563eb'],
  ['#134e5e', '#22c55e'],
  ['#312e81', '#7c3aed'],
  ['#0f172a', '#334155'],
]

function puzzlePath(ctx, x, y, size) {
  const tab = size * 0.22
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + size * 0.45, y)
  ctx.arc(x + size * 0.55, y - tab * 0.5, tab, Math.PI * 0.85, Math.PI * 0.15, true)
  ctx.lineTo(x + size, y)
  ctx.lineTo(x + size, y + size * 0.55)
  ctx.arc(x + size + tab * 0.5, y + size * 0.65, tab, Math.PI * 1.35, Math.PI * 0.65, false)
  ctx.lineTo(x + size, y + size)
  ctx.lineTo(x, y + size)
  ctx.closePath()
}

function drawSource(seed) {
  sourceCanvas = document.createElement('canvas')
  sourceCanvas.width = CANVAS_W
  sourceCanvas.height = CANVAS_H
  const ctx = sourceCanvas.getContext('2d', { alpha: false })
  if (!ctx) return

  const colors = bgGradients[seed % bgGradients.length]
  const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H)
  grad.addColorStop(0, colors[0])
  grad.addColorStop(1, colors[1])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  for (let i = 0; i < 10; i++) {
    const rx = (seed * 37 + i * 53) % CANVAS_W
    const ry = (seed * 19 + i * 71) % CANVAS_H
    const rr = 10 + ((seed + i * 13) % 22)
    ctx.beginPath()
    ctx.arc(rx, ry, rr, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255,255,255,${0.05 + (i % 4) * 0.03})`
    ctx.fill()
  }
}

function renderPuzzle() {
  if (!sourceCanvas || !bgCanvas.value || !pieceCanvas.value) return
  const bgCtx = bgCanvas.value.getContext('2d', { alpha: false })
  const pieceCtx = pieceCanvas.value.getContext('2d', { alpha: true })
  if (!bgCtx || !pieceCtx) return

  bgCtx.drawImage(sourceCanvas, 0, 0)

  bgCtx.save()
  puzzlePath(bgCtx, targetX, pieceY, PIECE)
  bgCtx.fillStyle = 'rgba(0,0,0,0.5)'
  bgCtx.fill()
  bgCtx.strokeStyle = 'rgba(255,255,255,0.3)'
  bgCtx.lineWidth = 1.5
  bgCtx.stroke()
  bgCtx.restore()

  pieceCtx.clearRect(0, 0, PIECE + 12, CANVAS_H)
  pieceCtx.save()
  puzzlePath(pieceCtx, 0, pieceY, PIECE)
  pieceCtx.clip()
  pieceCtx.drawImage(sourceCanvas, -targetX, 0)
  pieceCtx.restore()
  pieceCtx.save()
  puzzlePath(pieceCtx, 0, pieceY, PIECE)
  pieceCtx.strokeStyle = 'rgba(255,255,255,0.9)'
  pieceCtx.lineWidth = 2
  pieceCtx.stroke()
  pieceCtx.restore()

  imageReady.value = true
}

function pieceOffsetForSlider(x) {
  const max = Math.max(1, trackWidth - KNOB_SIZE)
  const ratio = x / max
  return ratio * (CANVAS_W - PIECE)
}

function applyDragVisuals(x) {
  const pieceX = pieceOffsetForSlider(x)
  const knob = knobRef.value
  const pieceWrap = pieceWrapRef.value
  const fill = fillRef.value
  if (knob) knob.style.transform = `translate3d(${x}px,0,0)`
  if (pieceWrap) pieceWrap.style.transform = `translate3d(${pieceX}px,0,0)`
  if (fill) fill.style.width = `${x + KNOB_SIZE / 2}px`
}

function scheduleDragVisuals(x) {
  dragX = x
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    applyDragVisuals(dragX)
  })
}

function resetDragVisuals() {
  dragX = 0
  showHint.value = true
  applyDragVisuals(0)
}

function measureTrack() {
  trackWidth = trackRef.value?.clientWidth || CANVAS_W
}

function resetPuzzle() {
  verified.value = false
  failMsg.value = false
  dragging = false
  draggingUi.value = false
  pointerId = null
  const seed = Math.floor(Math.random() * 10000)
  targetX = 52 + Math.floor(Math.random() * (CANVAS_W - PIECE - 96))
  pieceY = 20 + Math.floor(Math.random() * (CANVAS_H - PIECE - 40))
  imageReady.value = false
  drawSource(seed)
  nextTick(() => {
    measureTrack()
    renderPuzzle()
    resetDragVisuals()
  })
}

function clientX(e) {
  return e.touches?.[0]?.clientX ?? e.clientX
}

function onSliderStart(e) {
  if (verified.value) return
  if (e.button !== undefined && e.button !== 0) return
  measureTrack()
  dragging = true
  draggingUi.value = true
  showHint.value = false
  pointerId = e.pointerId
  failMsg.value = false
  trackRef.value?.setPointerCapture(pointerId)
}

function onSliderMove(e) {
  if (!dragging || e.pointerId !== pointerId) return
  const rect = trackRef.value?.getBoundingClientRect()
  if (!rect) return
  const max = Math.max(0, trackWidth - KNOB_SIZE)
  const x = Math.min(Math.max(0, clientX(e) - rect.left - KNOB_SIZE / 2), max)
  scheduleDragVisuals(x)
  if (e.cancelable) e.preventDefault()
}

function onSliderEnd(e) {
  if (!dragging || e.pointerId !== pointerId) return
  trackRef.value?.releasePointerCapture(pointerId)
  dragging = false
  draggingUi.value = false
  pointerId = null

  const max = Math.max(1, trackWidth - KNOB_SIZE)
  const guess = pieceOffsetForSlider(dragX)

  if (Math.abs(guess - targetX) <= TOLERANCE) {
    verified.value = true
    const snapX = (targetX / (CANVAS_W - PIECE)) * max
    applyDragVisuals(snapX)
    dragX = snapX
    setTimeout(() => emit('success'), 220)
  } else {
    failMsg.value = true
    setTimeout(() => {
      failMsg.value = false
      resetPuzzle()
    }, 450)
  }
}

function onSliderCancel(e) {
  if (e.pointerId !== pointerId) return
  dragging = false
  draggingUi.value = false
  pointerId = null
}

function onResize() {
  measureTrack()
  if (!verified.value) applyDragVisuals(dragX)
}

onMounted(() => {
  measureTrack()
  window.addEventListener('resize', onResize, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  if (rafId) cancelAnimationFrame(rafId)
})

watch(() => props.open, (open) => {
  if (open) resetPuzzle()
}, { immediate: true })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="slider-captcha">
      <div class="slider-captcha__backdrop" @click="emit('close')" />
      <div class="slider-captcha__panel" role="dialog" aria-modal="true">
        <header class="slider-captcha__head">
          <span>{{ verified ? t('auth.captchaSuccess') : t('auth.captchaTitle') }}</span>
          <div class="slider-captcha__actions">
            <button type="button" class="slider-captcha__icon-btn" :aria-label="t('auth.captchaRefresh')" @click="resetPuzzle">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
            </button>
            <button type="button" class="slider-captcha__icon-btn" :aria-label="t('common.close')" @click="emit('close')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </header>

        <div class="slider-captcha__stage" :class="{ 'slider-captcha__stage--fail': failMsg }">
          <canvas ref="bgCanvas" class="slider-captcha__bg" :width="CANVAS_W" :height="CANVAS_H" />
          <div ref="pieceWrapRef" class="slider-captcha__piece-wrap">
            <canvas ref="pieceCanvas" class="slider-captcha__piece" :width="PIECE + 12" :height="CANVAS_H" />
          </div>
          <div v-if="!imageReady" class="slider-captcha__loading">{{ t('common.loading') }}</div>
        </div>

        <div
          ref="trackRef"
          class="slider-captcha__track"
          :class="{
            'slider-captcha__track--dragging': draggingUi,
            'slider-captcha__track--ok': verified,
            'slider-captcha__track--fail': failMsg,
          }"
          @pointerdown="onSliderStart"
          @pointermove="onSliderMove"
          @pointerup="onSliderEnd"
          @pointercancel="onSliderCancel"
        >
          <div ref="fillRef" class="slider-captcha__fill" />
          <span v-if="showHint && !verified" class="slider-captcha__hint">
            {{ t('auth.captchaDrag') }}
          </span>
          <button
            ref="knobRef"
            type="button"
            class="slider-captcha__knob"
            :disabled="verified"
            @pointerdown.stop="onSliderStart"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>

        <p v-if="failMsg" class="slider-captcha__error">{{ t('auth.captchaFail') }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.slider-captcha {
  position: fixed;
  inset: 0;
  z-index: 10050;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
  }

  &__panel {
    position: relative;
    width: min(100%, 340px);
    background: #fff;
    border-radius: 12px;
    padding: 14px 14px 16px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.22);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
    font-size: 14px;
    font-weight: 600;
    color: #333;
  }

  &__actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  &__icon-btn {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 1px solid #e8e8e8;
    background: #fafafa;
    color: #888;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;

    svg {
      width: 14px;
      height: 14px;
    }
  }

  &__stage {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 1;
    border-radius: 8px;
    overflow: hidden;
    background: #e5e7eb;
    margin-bottom: 12px;
    contain: layout paint;

    &--fail {
      animation: captcha-shake 0.4s ease;
    }
  }

  &__bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  &__piece-wrap {
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
    will-change: transform;
    transform: translate3d(0, 0, 0);
    pointer-events: none;
    z-index: 2;
  }

  &__piece {
    height: 100%;
    width: auto;
    display: block;
  }

  &__loading {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: #999;
    background: rgba(255, 255, 255, 0.65);
  }

  &__track {
    position: relative;
    height: 44px;
    border-radius: 22px;
    background: #f3f4f6;
    border: 1px solid #e5e7eb;
    touch-action: none;
    user-select: none;
    overflow: hidden;

    &--dragging {
      border-color: #93c5fd;
    }

    &--ok {
      border-color: #86efac;
      background: #f0fdf4;
    }

    &--fail {
      border-color: #fca5a5;
      background: #fef2f2;
    }
  }

  &__fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 22px;
    background: linear-gradient(90deg, rgba(59, 130, 246, 0.18), rgba(59, 130, 246, 0.06));
    border-radius: 22px 0 0 22px;
    pointer-events: none;
    will-change: width;
  }

  &__hint {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: #9ca3af;
    pointer-events: none;
    padding-left: 36px;
  }

  &__knob {
    position: absolute;
    left: 0;
    top: 0;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: none;
    background: linear-gradient(180deg, #60a5fa, #3b82f6);
    color: #fff;
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: grab;
    z-index: 2;
    will-change: transform;
    transform: translate3d(0, 0, 0);

    svg {
      width: 18px;
      height: 18px;
    }

    &:disabled {
      cursor: default;
      background: linear-gradient(180deg, #4ade80, #22c55e);
    }
  }

  &__error {
    margin-top: 10px;
    font-size: 12px;
    color: #ef4444;
    text-align: center;
  }
}

@keyframes captcha-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  50% { transform: translateX(5px); }
  75% { transform: translateX(-3px); }
}
</style>
