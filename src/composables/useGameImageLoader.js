import { reactive } from 'vue'
import {
  gameCoverImageSrc,
  nextGameImageStage,
} from '@/utils/media'

const LOAD_TIMEOUT_MS = 8000

/** 游戏封面：按 CDN 特性选择直链/代理，失败自动切换并重试 */
export function useGameImageLoader() {
  const imageErrors = reactive(Object.create(null))
  const loadedImages = reactive(Object.create(null))
  const gameImageRetry = reactive(Object.create(null))
  const loadTimers = new Map()

  function clearStateRecord(record) {
    for (const key of Object.keys(record)) delete record[key]
  }

  function resetImageState() {
    clearStateRecord(imageErrors)
    clearStateRecord(loadedImages)
    clearStateRecord(gameImageRetry)
    loadTimers.forEach((timer) => clearTimeout(timer))
    loadTimers.clear()
  }

  function clearLoadTimeout(id) {
    const timer = loadTimers.get(id)
    if (timer) {
      clearTimeout(timer)
      loadTimers.delete(id)
    }
  }

  function hasImageError(id) {
    return Boolean(imageErrors[id])
  }

  function isImageLoaded(gameOrId) {
    const id = typeof gameOrId === 'object' ? gameOrId?.id : gameOrId
    return Boolean(loadedImages[id])
  }

  function gameCoverSrc(game) {
    const raw = String(game?.image || '').trim()
    if (!raw) return ''
    const stage = gameImageRetry[game.id] ?? 0
    return gameCoverImageSrc(raw, stage)
  }

  function onImgError(id) {
    clearLoadTimeout(id)
    imageErrors[id] = true
  }

  function onGameImgError(game, event) {
    const img = event?.target
    const raw = String(game?.image || '').trim()
    if (!img || !raw) {
      onImgError(game.id)
      return
    }
    clearLoadTimeout(game.id)
    const stage = gameImageRetry[game.id] ?? 0
    const next = nextGameImageStage(raw, stage)
    if (next >= 0) {
      gameImageRetry[game.id] = next
      img.src = gameCoverImageSrc(raw, next)
      startImageTimeout(game, img)
      return
    }
    onImgError(game.id)
  }

  function startImageTimeout(game, img) {
    if (!game?.id || !img) return
    clearLoadTimeout(game.id)
    const id = game.id
    const timer = setTimeout(() => {
      if (loadedImages[id] || imageErrors[id]) return
      onGameImgError(game, { target: img })
    }, LOAD_TIMEOUT_MS)
    loadTimers.set(id, timer)
  }

  function onImageStart(game, event) {
    const img = event?.target
    if (img?.complete && img.naturalWidth > 0) {
      onImgLoad(game.id)
      return
    }
    startImageTimeout(game, img)
  }

  function gameCoverFallback(game) {
    return !game?.image || hasImageError(game.id)
  }

  function gameCoverLoading(game) {
    return game?.image && !isImageLoaded(game.id) && !hasImageError(game.id)
  }

  function onImgLoad(id) {
    clearLoadTimeout(id)
    loadedImages[id] = true
  }

  function preloadGameImages(games, limit = 12) {
    ;(games || []).slice(0, limit).forEach((game) => {
      const raw = String(game?.image || '').trim()
      if (!raw || loadedImages[game.id]) return
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => { loadedImages[game.id] = true }
      img.onerror = () => { imageErrors[game.id] = true }
      img.src = gameCoverImageSrc(raw, 0)
    })
  }

  return {
    imageErrors,
    loadedImages,
    gameImageRetry,
    resetImageState,
    hasImageError,
    isImageLoaded,
    gameCoverSrc,
    onImgError,
    onGameImgError,
    onImageStart,
    gameCoverFallback,
    gameCoverLoading,
    onImgLoad,
    preloadGameImages,
  }
}
