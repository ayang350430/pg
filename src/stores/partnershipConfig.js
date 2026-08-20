import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/api'
import { partnershipCommissionTiers as DEFAULT_TIERS } from '@/data/partnershipPlan'

export const usePartnershipConfigStore = defineStore('partnershipConfig', () => {
  const tiers = ref([...DEFAULT_TIERS])
  const activeRechargeMin = ref(1000)
  const activeBetMin = ref(3000)
  const minActiveForPayout = ref(5)
  const commissionRateRange = ref('35%-70%')
  const loaded = ref(false)

  const tierList = computed(() => tiers.value)

  function applyConfig(data) {
    if (Array.isArray(data?.tiers) && data.tiers.length) {
      tiers.value = data.tiers.map((t) => ({
        profitMin: Number(t.profitMin) || 0,
        profitMax: t.profitMax == null ? null : Number(t.profitMax),
        members: Number(t.members) || 1,
        rate: Number(t.rate) || 0,
      }))
    }
    if (data?.activeRechargeMin != null) activeRechargeMin.value = Number(data.activeRechargeMin)
    if (data?.activeBetMin != null) activeBetMin.value = Number(data.activeBetMin)
    if (data?.minActiveForPayout != null) minActiveForPayout.value = Number(data.minActiveForPayout)
    if (data?.commissionRateRange) commissionRateRange.value = data.commissionRateRange
    else {
      const min = tiers.value[0]?.rate ?? 35
      const max = tiers.value[tiers.value.length - 1]?.rate ?? 70
      commissionRateRange.value = `${min}%-${max}%`
    }
  }

  async function fetchConfig(force = false) {
    if (loaded.value && !force) return
    try {
      const res = await api.getPartnershipConfig()
      applyConfig(res.data)
    } catch {
      applyConfig({ tiers: DEFAULT_TIERS })
    }
    loaded.value = true
  }

  return {
    tiers,
    tierList,
    activeRechargeMin,
    activeBetMin,
    minActiveForPayout,
    commissionRateRange,
    loaded,
    applyConfig,
    fetchConfig,
  }
})
