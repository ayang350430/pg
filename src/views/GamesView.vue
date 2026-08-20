<script setup>
import { ref, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from '@/stores'
import { categories } from '@/api/mock'
import GameCard from '@/components/GameCard.vue'

const { t } = useI18n()
const gameStore = useGameStore()

const activeCategory = ref('all')
const search = ref('')

/** 分类列表 */
const categoryItems = categories.map((c) => ({
  ...c,
  label: t(`games.${c.key}`),
}))

/** 过滤后的游戏列表 */
const filteredGames = ref([])

function applyFilter() {
  /** 当前游戏列表 */
  let list = gameStore.games
  /** 如果搜索输入不为空，则过滤游戏列表 */
  if (search.value.trim()) {
    const q = search.value.toLowerCase()
    list = list.filter((g) => g.name.toLowerCase().includes(q))
  }
  /** 更新过滤后的游戏列表 */
  filteredGames.value = list
}

/** 监听游戏列表和搜索输入变化，应用过滤 */
watch([() => gameStore.games, search], applyFilter)

/** 选择分类 */
async function selectCategory(id) {
  activeCategory.value = id
  await gameStore.fetchGames(id)
  applyFilter()
}

/** 组件挂载时，获取所有游戏 */
onMounted(async () => {
  await gameStore.fetchGames('all')
  applyFilter()
})
</script>

<template>
  <div class="games-page">
    <h1 class="page-title">{{ t('games.title') }}</h1>

    <input v-model="search" type="search" class="games-page__search" :placeholder="t('games.search')" />

    <div class="games-page__tabs">
      <button
        v-for="cat in categoryItems"
        :key="cat.id"
        type="button"
        class="games-page__tab"
        :class="{ 'games-page__tab--active': activeCategory === cat.id }"
        @click="selectCategory(cat.id)"
      >
        <span>{{ cat.icon }}</span>
        {{ cat.label }}
      </button>
    </div>

    <div class="games-page__grid">
      <GameCard v-for="game in filteredGames" :key="game.id" :game="game" />
    </div>

    <p v-if="!filteredGames.length" class="text-muted games-page__empty">
      {{ t('common.loading') }}
    </p>
  </div>
</template>

<style scoped lang="scss">
.games-page {
  min-height: 100%;
  background: #fff;
  padding: 16px;
  &__search {
    margin-bottom: 16px;
  }

  &__tabs {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    margin-bottom: 16px;
    padding-bottom: 4px;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__tab {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 20px;
    border: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: 13px;
    white-space: nowrap;
    transition: all 0.2s;

    &--active {
      background: rgba(0, 210, 106, 0.15);
      border-color: var(--accent);
      color: var(--accent);
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  &__empty {
    text-align: center;
    padding: 40px;
  }
}

@media (min-width: 768px) {
  .games-page__grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
  }
}
</style>
