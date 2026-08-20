import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import i18n from './i18n'
import { useLocaleConfigStore } from '@/stores/localeConfig'
import { loadPublicSiteUrl } from '@/utils/publicSiteUrl'
import { pingPresence, startPresenceHeartbeat, pingPresenceNow } from './composables/usePresence'
import { initAppTheme } from './composables/useAppTheme'
import { initCapacitor } from './capacitor'
import { initAppInstallPrompt } from './composables/useAppDownload'
import './styles/global.scss'
import './styles/iconfont.css'

function routePresence(route) {
  if (!route || route.path.startsWith('/admin')) return null
  const name = route.name ? String(route.name) : 'Guest'
  const tabActions = {
    Home: '首页',
    Invite: '邀请页',
    Events: '活动页',
    Vip: '会员页',
    Profile: '我的',
  }
  let action = tabActions[name] || '浏览'
  if (name === 'GamePlay') action = `玩游戏 ${route.params.id || ''}`.trim()
  else if (name === 'Account') action = '充值/提现'
  return { page: name, path: route.fullPath, action }
}

router.afterEach((to) => {
  const info = routePresence(to)
  if (info) {
    pingPresence(info)
    setTimeout(() => pingPresence(info), 300)
  }
})

router.isReady().then(() => {
  initAppTheme()
  initCapacitor()
  initAppInstallPrompt()
  startPresenceHeartbeat(() => routePresence(router.currentRoute.value))
})

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)
app.use(i18n)

useLocaleConfigStore(pinia).fetchConfig()
  .then(() => loadPublicSiteUrl())
  .finally(() => {
    app.mount('#app')
  })
