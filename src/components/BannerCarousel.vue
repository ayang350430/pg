<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  banners: { type: Array, default: () => [] },
})

const current = ref(0)
let timer = null

function goTo(index) {
  current.value = index
}

onMounted(() => {
  if (props.banners.length <= 1) return
  timer = setInterval(() => {
    current.value = (current.value + 1) % props.banners.length
  }, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="banner">
    <div
      v-for="(banner, i) in banners"
      :key="banner.id"
      class="banner__slide"
      :class="{ 'banner__slide--active': i === current }"
      :style="{ background: banner.gradient }"
    >
      <div class="banner__content">
        <h2 class="banner__title">{{ banner.title }}</h2>
        <p class="banner__subtitle">{{ banner.subtitle }}</p>
      </div>
    </div>
    <div v-if="banners.length > 1" class="banner__dots">
      <button
        v-for="(_, i) in banners"
        :key="i"
        type="button"
        class="banner__dot"
        :class="{ 'banner__dot--active': i === current }"
        @click="goTo(i)"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.banner {
  position: relative;
  border-radius: var(--radius);
  overflow: hidden;
  height: 140px;
  margin-bottom: 20px;

  &__slide {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 0.5s;
    display: flex;
    align-items: center;
    padding: 20px 24px;

    &--active {
      opacity: 1;
    }
  }

  &__title {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 6px;
  }

  &__subtitle {
    font-size: 13px;
    color: var(--text-secondary);
  }

  &__dots {
    position: absolute;
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 6px;
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.3);
    padding: 0;

    &--active {
      background: var(--accent);
      width: 20px;
      border-radius: 4px;
    }
  }
}

@media (min-width: 768px) {
  .banner {
    height: 180px;

    &__title {
      font-size: 24px;
    }
  }
}
</style>
