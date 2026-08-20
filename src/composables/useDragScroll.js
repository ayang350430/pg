import { onMounted, onUnmounted, watch } from 'vue'

/** 鼠标/触摸按住拖动横向滚动 */
export function useDragScroll(containerRef) {
  let dragging = false
  let startX = 0
  let scrollLeft = 0
  let moved = false
  let el = null

  function pageX(e) {
    return e.touches?.[0]?.pageX ?? e.pageX
  }

  function onStart(e) {
    if (!el) return
    if (e.type === 'mousedown' && e.button !== 0) return
    dragging = true
    moved = false
    startX = pageX(e)
    scrollLeft = el.scrollLeft
    el.classList.add('is-drag-scroll')
  }

  function onMove(e) {
    if (!dragging || !el) return
    const dx = pageX(e) - startX
    if (Math.abs(dx) > 4) moved = true
    if (!moved) return
    if (e.cancelable) e.preventDefault()
    el.scrollLeft = scrollLeft - dx
  }

  function endDrag() {
    if (!dragging) return
    dragging = false
    el?.classList.remove('is-drag-scroll')
  }

  function onClickCapture(e) {
    if (moved) {
      e.preventDefault()
      e.stopImmediatePropagation()
      moved = false
    }
  }

  function bind(target) {
    unbind()
    if (!target) return
    el = target
    el.addEventListener('mousedown', onStart)
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', endDrag)
    el.addEventListener('touchcancel', endDrag)
    el.addEventListener('click', onClickCapture, true)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', endDrag)
  }

  function unbind() {
    if (!el) return
    el.removeEventListener('mousedown', onStart)
    el.removeEventListener('touchstart', onStart)
    el.removeEventListener('touchmove', onMove)
    el.removeEventListener('touchend', endDrag)
    el.removeEventListener('touchcancel', endDrag)
    el.removeEventListener('click', onClickCapture, true)
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', endDrag)
    el = null
  }

  onMounted(() => {
    bind(containerRef.value)
  })

  const stopWatch = watch(
    () => containerRef.value,
    (v) => bind(v),
    { flush: 'post' },
  )

  onUnmounted(() => {
    stopWatch()
    unbind()
  })
}

export const PROVIDER_ORDER = ['pg', 'jdb', 'jili', 'pp', 'cq9', 'fc', 'lgd', 'wg', 'db', 'booongo', 'evoplay', 'habanero']

export function sortProviders(list) {
  const rank = new Map(PROVIDER_ORDER.map((id, i) => [id, i]))
  return [...list].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : 999
    const rb = rank.has(b.id) ? rank.get(b.id) : 999
    if (ra !== rb) return ra - rb
    return String(a.id).localeCompare(String(b.id))
  })
}
