<script setup>
defineProps({
  height: {
    type: Number,
    default: 20,
  },
})

/** 略扁但不横向过宽 */
const cellW = 2.65
const cellH = 2.25
const gapX = 0.5
const gapY = 0.45
const stepX = cellW + gapX
const stepY = cellH + gapY
const fill = '#a898df'
const pad = 1

const gapCols = 1

/** 5 行 × 5 列，整体更窄 */
const pMask = [
  '11110',
  '11001',
  '11110',
  '11000',
  '11000',
]

const gMask = [
  '01111',
  '11001',
  '11011',
  '11001',
  '01110',
]

function blocksFromMask(mask, colOffset = 0) {
  const blocks = []
  mask.forEach((row, rowIndex) => {
    ;[...row].forEach((value, colIndex) => {
      if (value !== '1') return
      blocks.push({
        x: (colIndex + colOffset) * stepX,
        y: rowIndex * stepY,
      })
    })
  })
  return blocks
}

const gOffset = pMask[0].length + gapCols
const blocks = [
  ...blocksFromMask(pMask, 0),
  ...blocksFromMask(gMask, gOffset),
]

const colCount = pMask[0].length + gapCols + gMask[0].length
const rowCount = pMask.length
const contentWidth = colCount * stepX - gapX
const contentHeight = rowCount * stepY - gapY
</script>

<template>
  <svg
    class="pg-dot-logo"
    :height="height"
    :viewBox="`${-pad} ${-pad} ${contentWidth + pad * 2} ${contentHeight + pad * 2}`"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect
      v-for="(block, index) in blocks"
      :key="index"
      :x="block.x"
      :y="block.y"
      :width="cellW"
      :height="cellH"
      :fill="fill"
    />
  </svg>
</template>

<style scoped lang="scss">
.pg-dot-logo {
  display: block;
  width: auto;
  overflow: visible;
}
</style>
