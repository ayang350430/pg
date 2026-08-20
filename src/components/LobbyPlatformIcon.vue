<script setup>
import { computed, useId } from 'vue'

const props = defineProps({
  kind: { type: String, required: true },
  providerId: { type: String, default: '' },
  color: { type: String, default: '#888888' },
  label: { type: String, default: '' },
})

const uid = useId().replace(/:/g, '')

/** 预生成 2.5D 套图；其余厂商走增强渐变字母徽章 */
const ILLUSTRATED = {
  all: '/static/lobby/all.webp',
  favorites: '/static/lobby/favorites.webp',
  pg: '/static/lobby/pg.webp',
  jdb: '/static/lobby/jdb.webp',
  jili: '/static/lobby/jili.webp',
  pp: '/static/lobby/pp.webp',
  cq9: '/static/lobby/cq9.webp',
  fc: '/static/lobby/fc.webp',
}

const monogram = computed(() => {
  const raw = String(props.label || props.providerId || '').trim()
  if (!raw) return '?'
  if (raw.length <= 3) return raw.toUpperCase()
  return raw.slice(0, 2).toUpperCase()
})

const tone = computed(() => props.color || '#888888')

const illustratedSrc = computed(() => {
  if (props.kind === 'all') return ILLUSTRATED.all
  if (props.kind === 'favorites') return ILLUSTRATED.favorites
  if (props.kind === 'provider') {
    const id = String(props.providerId || '').toLowerCase()
    return ILLUSTRATED[id] || ''
  }
  return ''
})
</script>

<template>
  <span
    class="lobby-platform-icon"
    :class="`lobby-platform-icon--${kind}`"
    :style="kind === 'provider' && !illustratedSrc ? { '--brand': tone } : undefined"
  >
    <img
      v-if="illustratedSrc"
      :src="illustratedSrc"
      alt=""
      class="lobby-platform-icon__art"
      draggable="false"
    />

    <template v-else-if="kind === 'all'">
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="34" height="34" rx="11" :fill="`url(#${uid}-all-bg)`" />
        <rect x="8" y="8" width="10" height="10" rx="2.5" fill="#cbb8ff" />
        <rect x="22" y="8" width="10" height="10" rx="2.5" fill="var(--accent-hover)" />
        <rect x="8" y="22" width="10" height="10" rx="2.5" fill="var(--accent-hover)" />
        <rect x="22" y="22" width="10" height="10" rx="2.5" fill="#cbb8ff" />
        <defs>
          <linearGradient :id="`${uid}-all-bg`" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop stop-color="var(--accent-soft-bg-3)" />
            <stop offset="1" stop-color="#d4c4f5" />
          </linearGradient>
        </defs>
      </svg>
    </template>

    <template v-else-if="kind === 'favorites'">
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="34" height="34" rx="11" :fill="`url(#${uid}-fav-bg)`" />
        <path
          transform="translate(0 0.8)"
          d="M20 27.6c-4.9-3.5-8-6.2-8-9.4 0-2.5 1.9-4.4 4.3-4.4 1.5 0 2.9.8 3.7 2 0.8-1.2 2.2-2 3.7-2 2.4 0 4.3 1.9 4.3 4.4 0 3.2-3.1 5.9-8 9.4z"
          :fill="`url(#${uid}-fav-heart)`"
        />
        <defs>
          <linearGradient :id="`${uid}-fav-bg`" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop stop-color="#ffe8ec" />
            <stop offset="1" stop-color="#ffd0d8" />
          </linearGradient>
          <linearGradient :id="`${uid}-fav-heart`" x1="14" y1="14" x2="26" y2="28" gradientUnits="userSpaceOnUse">
            <stop stop-color="#ff6b6b" />
            <stop offset="1" stop-color="#e74c3c" />
          </linearGradient>
        </defs>
      </svg>
    </template>

    <span v-else class="lobby-platform-icon__badge" :data-len="monogram.length">
      <span class="lobby-platform-icon__badge-shine" aria-hidden="true" />
      {{ monogram }}
    </span>
  </span>
</template>

<style scoped lang="scss">
.lobby-platform-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.12));

  svg {
    width: 44px;
    height: 44px;
    display: block;
  }

  &__art {
    width: 44px;
    height: 44px;
    object-fit: cover;
    border-radius: 12px;
    display: block;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.35),
      0 2px 6px rgba(0, 0, 0, 0.12);
  }

  &__badge {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    color: #fff;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.04em;
    line-height: 1;
    overflow: hidden;
    background:
      linear-gradient(155deg, color-mix(in srgb, var(--brand) 70%, #fff) 0%, var(--brand) 48%, color-mix(in srgb, var(--brand) 68%, #111) 100%);
    border: 1px solid color-mix(in srgb, var(--brand) 55%, #fff);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.42),
      inset 0 -2px 4px rgba(0, 0, 0, 0.18),
      0 3px 8px color-mix(in srgb, var(--brand) 32%, transparent);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);

    &[data-len='3'] {
      font-size: 11px;
      letter-spacing: 0.02em;
    }

    &[data-len='4'] {
      font-size: 9px;
      letter-spacing: 0;
    }
  }

  &__badge-shine {
    position: absolute;
    inset: 0;
    background: linear-gradient(145deg, rgba(255, 255, 255, 0.38) 0%, transparent 46%);
    pointer-events: none;
  }
}
</style>
