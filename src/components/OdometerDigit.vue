<script setup>
import { ref, watch, onMounted } from 'vue'

const props = defineProps({
  value: { type: Number, required: true },
})

const ROW_H = 28
const offset = ref(props.value)
const animate = ref(false)
const prevValue = ref(props.value)

function applyValue(next) {
  const prev = prevValue.value
  if (next === prev) return

  animate.value = true

  if (next > prev) {
    offset.value = next
  } else {
    offset.value = next + 10
    window.setTimeout(() => {
      animate.value = false
      offset.value = next
      prevValue.value = next
      requestAnimationFrame(() => {
        animate.value = true
      })
    }, 650)
    return
  }

  prevValue.value = next
}

watch(
  () => props.value,
  (next) => applyValue(next),
)

onMounted(() => {
  offset.value = props.value
  prevValue.value = props.value
  requestAnimationFrame(() => {
    animate.value = true
  })
})
</script>

<template>
  <span class="odometer-digit">
    <span
      class="odometer-digit__reel"
      :class="{ 'odometer-digit__reel--animate': animate }"
      :style="{ transform: `translate3d(0, ${-offset * ROW_H}px, 0)` }"
    >
      <span v-for="n in 20" :key="n" class="odometer-digit__num">{{ (n - 1) % 10 }}</span>
    </span>
  </span>
</template>

<style scoped lang="scss">
.odometer-digit {
  display: inline-block;
  width: 20px;
  height: 28px;
  overflow: hidden;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 4px;
  flex-shrink: 0;
  box-shadow: var(--shadow);
  vertical-align: top;

  &__reel {
    display: block;
    transform: translate3d(0, 0, 0);
    will-change: transform;

    &--animate {
      transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
    }
  }

  &__num {
    display: block;
    height: 28px;
    line-height: 28px;
    text-align: center;
    font-size: 14px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
  }
}
</style>
