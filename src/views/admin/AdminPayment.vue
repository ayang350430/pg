<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { adminApi } from '@/api/admin'
import { decodeQrFromImage } from '@/utils/payQr'

const form = ref({
  usdt: { enabled: true, minDeposit: 10 },
  cny: {
    enabled: true,
    mode: 'qrcode',
    minDeposit: 50,
    qrcode: {
      enabled: true,
      wechat: { url: '', payload: '', label: '微信支付', enabled: true },
      alipay: { url: '', payload: '', label: '支付宝', enabled: true },
    },
    merchant: {
      enabled: false,
      provider: 'GlobalPay',
      apiUrl: 'https://api.globalpayqs.com',
      merchantId: '220260806070001',
      secretKey: 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM',
      privateKey: '',
      merchantPublicKey: '',
      platformPublicKey: '',
      methodCode: '',
      methods: [
        { code: 'ApplePay', label: 'ApplePay', enabled: true, currency: 'USD' },
        { code: 'GooglePay', label: 'GooglePay', enabled: true, currency: 'USD' },
        { code: 'PayPal', label: 'PayPal', enabled: true, currency: 'USD' },
        { code: 'Venmo', label: 'Venmo', enabled: true, currency: 'USD' },
        { code: 'Cash', label: 'Cash', enabled: true, currency: 'USD' },
      ],
      payCurrency: 'USD',
      note: '请按页面完成支付，到账后自动入账',
    },
  },
})
const PAY_CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD' },
  { value: 'CNY', label: 'CNY' },
  { value: 'HKD', label: 'HKD' },
  { value: 'BRL', label: 'BRL' },
]
const msg = ref('')
const msgTone = ref('ok')
const generatingKeys = ref(false)
const testingSign = ref(false)
const uploading = ref('')
const gameCurrencyForm = ref({
  defaultCurrency: 'USD',
  rateFetchedAt: null,
  rateSource: '',
  lines: [
    { code: 'USD', label: '美元', enabled: true, usdtRate: 1, marketRate: 1, rateManual: false },
    { code: 'CNY', label: '人民币', enabled: true, usdtRate: 7.25, marketRate: 7.25, rateManual: false },
    { code: 'HKD', label: '港元', enabled: true, usdtRate: 7.85, marketRate: 7.85, rateManual: false },
  ],
})
const gameCurrencyMsg = ref('')
const gameCurrencySyncing = ref(false)

const cnyLine = computed(() => gameCurrencyForm.value.lines?.find((l) => l.code === 'CNY') || null)

const qrcodeEnabled = computed(() => form.value.cny.qrcode.enabled !== false)
const merchantEnabled = computed(() => form.value.cny.merchant.enabled === true)
const merchantIdReady = computed(() => String(form.value.cny.merchant.merchantId || '').trim().length > 0)
const merchantSecretReady = computed(() => String(form.value.cny.merchant.secretKey || '').trim().length > 0)
const merchantKeyReady = computed(() => String(form.value.cny.merchant.privateKey || '').trim().length > 0)
const merchantApiReady = computed(() => String(form.value.cny.merchant.apiUrl || '').trim().length > 0)
const merchantMethodReady = computed(() => {
  const methods = form.value.cny.merchant.methods || []
  return methods.some((item) => item.enabled !== false && String(item.code || '').trim())
})
const merchantPubReady = computed(() => String(form.value.cny.merchant.platformPublicKey || '').trim().length > 0)
const merchantAppPubReady = computed(() => String(form.value.cny.merchant.merchantPublicKey || '').trim().length > 0)

const merchantReady = computed(() => merchantEnabled.value && merchantIdReady.value && merchantKeyReady.value && merchantMethodReady.value)

const merchantStatus = computed(() => {
  if (!merchantEnabled.value) return { tone: 'muted', label: '未启用' }
  if (!merchantIdReady.value || !merchantKeyReady.value || !merchantMethodReady.value) return { tone: 'warn', label: '待完善' }
  return { tone: 'ok', label: '已开放（自动到账）' }
})

const cnyConfigTab = ref('qrcode')

function setMsg(text, tone = 'ok') {
  msg.value = text
  msgTone.value = tone
}

function onCnyModeChange() {
  if (form.value.cny.mode === 'merchant') {
    cnyConfigTab.value = 'merchant'
    setMsg('已选择商户通道：请切换到「商户通道」标签，启用并填写前台提示', 'info')
  }
}

function fillMerchantDefaults(merchant = {}) {
  const next = merchant && typeof merchant === 'object' ? merchant : {}
  const oldId = String(next.merchantId || '').trim()
  const oldKey = String(next.secretKey || '').trim()
  if (!next.provider) next.provider = 'GlobalPay'
  if (!next.apiUrl) next.apiUrl = 'https://api.globalpayqs.com'
  if (!oldId || oldId === '2100' || oldId === 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM') {
    next.merchantId = '220260806070001'
  }
  if (!oldKey || oldKey === 'RxddxDRFmAMbMuvDDcACxdvAffvItNeh' || oldKey === next.merchantId) {
    next.secretKey = 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM'
  }
  if (next.privateKey == null) next.privateKey = ''
  if (next.merchantPublicKey == null) next.merchantPublicKey = ''
  if (next.platformPublicKey == null) next.platformPublicKey = ''
  if (next.methodCode == null) next.methodCode = ''
  const fallbackCurrency = String(next.payCurrency || 'USD').trim().toUpperCase() || 'USD'
  if (!Array.isArray(next.methods) || !next.methods.length) {
    next.methods = [
      { code: 'ApplePay', label: 'ApplePay', enabled: true, currency: fallbackCurrency },
      { code: 'GooglePay', label: 'GooglePay', enabled: true, currency: fallbackCurrency },
      { code: 'PayPal', label: 'PayPal', enabled: true, currency: fallbackCurrency },
      { code: 'Venmo', label: 'Venmo', enabled: true, currency: fallbackCurrency },
      { code: 'Cash', label: 'Cash', enabled: true, currency: fallbackCurrency },
    ]
    if (/^USD$/i.test(String(next.methodCode || '').trim())) next.methodCode = 'ApplePay'
  } else {
    next.methods = next.methods.map((item) => ({
      ...item,
      currency: String(item.currency || fallbackCurrency).toUpperCase(),
    }))
  }
  if (!next.payCurrency) next.payCurrency = fallbackCurrency
  if (!String(next.note || '').trim()) next.note = '请按页面完成支付，到账后自动入账'
  return next
}

function addPayMethod() {
  if (!Array.isArray(form.value.cny.merchant.methods)) form.value.cny.merchant.methods = []
  form.value.cny.merchant.methods.push({
    code: '',
    label: '',
    enabled: true,
    currency: form.value.cny.merchant.payCurrency || 'USD',
  })
}

function removePayMethod(index) {
  form.value.cny.merchant.methods.splice(index, 1)
}

function applyPayCurrencyToMethods() {
  const currency = form.value.cny.merchant.payCurrency || 'USD'
  for (const item of form.value.cny.merchant.methods || []) {
    item.currency = currency
  }
}

function fillUsdPayMethods() {
  const currency = form.value.cny.merchant.payCurrency || 'USD'
  form.value.cny.merchant.methods = [
    { code: 'ApplePay', label: 'ApplePay', enabled: true, currency },
    { code: 'GooglePay', label: 'GooglePay', enabled: true, currency },
    { code: 'PayPal', label: 'PayPal', enabled: true, currency },
    { code: 'Venmo', label: 'Venmo', enabled: true, currency },
    { code: 'Cash', label: 'Cash', enabled: true, currency },
  ]
  form.value.cny.merchant.methodCode = 'ApplePay'
  setMsg(`已填入上游通道，币种 ${currency}。可在每条通道单独改币种`, 'ok')
}

function onQrcodeEnabledChange() {
  if (form.value.cny.qrcode.enabled) {
    form.value.cny.enabled = true
    setMsg('扫码收款已开启，保存后前台可显示微信 / 支付宝', 'info')
    return
  }
  setMsg('扫码收款已关闭，用户端将同时隐藏微信和支付宝；收款码仍保留', 'info')
}

function onMerchantEnabledChange() {
  if (form.value.cny.merchant.enabled) {
    form.value.cny.enabled = true
    cnyConfigTab.value = 'merchant'
    fillMerchantDefaults(form.value.cny.merchant)
    setMsg('已启用商户通道，并打开人民币充值。保存后前台即可选择该通道', 'info')
    return
  }
  setMsg('商户通道已关闭，用户端将不显示该通道；微信/支付宝不受影响', 'info')
}

function formatRateTime(value) {
  if (!value) return '尚未同步'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '尚未同步'
  return d.toLocaleString('zh-CN', { hour12: false })
}

async function loadGameCurrency() {
  const res = await adminApi.gameCurrency.get()
  gameCurrencyForm.value = res.data
}

async function saveGameCurrency() {
  const res = await adminApi.gameCurrency.save(gameCurrencyForm.value)
  gameCurrencyForm.value = res.data
  gameCurrencyMsg.value = '汇率配置已保存'
}

async function syncGameCurrencyRates() {
  gameCurrencySyncing.value = true
  gameCurrencyMsg.value = ''
  try {
    const res = await adminApi.gameCurrency.syncRates(true)
    gameCurrencyForm.value = res.data.settings
    if (res.data.skipped) {
      gameCurrencyMsg.value = res.data.reason === 'already_synced_today'
        ? '今日已同步，可稍后再试'
        : '同步进行中'
    } else {
      const codes = (res.data.updatedCodes || []).join('、') || '无变更'
      gameCurrencyMsg.value = `已从 ${res.data.source || '市场'} 更新（${codes}）`
    }
  } catch (e) {
    gameCurrencyMsg.value = e.message || '同步失败'
  } finally {
    gameCurrencySyncing.value = false
  }
}

function onRateManualToggle(line) {
  if (!line.rateManual && line.marketRate != null) {
    line.usdtRate = line.marketRate
  }
}

async function load() {
  const res = await adminApi.payment.get()
  form.value = res.data
  if (form.value.cny.qrcode.enabled == null) form.value.cny.qrcode.enabled = true
  fillMerchantDefaults(form.value.cny.merchant)
  if (form.value.cny.merchant?.enabled) {
    form.value.cny.enabled = true
    cnyConfigTab.value = 'merchant'
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function compressImageFile(file, maxEdge = 1024, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('图片处理失败'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('无法读取图片'))
    }
    img.src = url
  })
}

async function prepareQrDataUrl(file) {
  if (!file.type.startsWith('image/')) throw new Error('请上传图片文件')
  if (file.size > 8 * 1024 * 1024) throw new Error('图片不能超过 8MB')
  try {
    return await compressImageFile(file)
  } catch {
    return readFileAsDataUrl(file)
  }
}

async function uploadQr(kind, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploading.value = kind
  msg.value = ''
  try {
    const dataUrl = await prepareQrDataUrl(file)
    const res = await adminApi.payment.uploadQrcode(kind, dataUrl)
    form.value.cny.qrcode[kind].url = res.data.url
    const payload = await decodeQrFromImage(dataUrl)
    form.value.cny.qrcode[kind].payload = payload
    if (payload) {
      await adminApi.payment.save(form.value)
      msg.value = `${kind === 'wechat' ? '微信' : '支付宝'}收款码已上传，前台将转义后展示`
    } else {
      msg.value = `${kind === 'wechat' ? '微信' : '支付宝'}收款码已上传，未能识别码内容，请换一张更清晰的图`
    }
  } catch (e) {
    alert(e.message || '上传失败')
  } finally {
    uploading.value = ''
  }
}

async function generateMerchantKeys() {
  if (!window.confirm('会覆盖当前私钥。新公钥必须先粘贴到 GlobalPay 商户后台并保存，否则上游会一直报签名验证失败。确定继续？')) {
    return
  }
  generatingKeys.value = true
  try {
    const res = await adminApi.payment.generateRsaKeys(true)
    if (res.data?.settings) {
      form.value = res.data.settings
      fillMerchantDefaults(form.value.cny.merchant)
    } else if (res.data?.merchantPublicKey) {
      form.value.cny.merchant.merchantPublicKey = res.data.merchantPublicKey
    }
    setMsg('私钥已写入。请先复制应用公钥到 GlobalPay 保存，再点「测试上游签名」。', 'ok')
  } catch (e) {
    setMsg(e.message || '生成密钥失败', 'warn')
  } finally {
    generatingKeys.value = false
  }
}

async function testMerchantSign() {
  testingSign.value = true
  try {
    const res = await adminApi.payment.testRsaSign()
    const data = res.data || {}
    if (data.ok) {
      setMsg(`上游签名已通过（${data.code} ${data.msg || ''}）`, 'ok')
    } else {
      setMsg(data.hint || data.msg || '上游签名失败', 'warn')
    }
  } catch (e) {
    setMsg(e.message || '测试签名失败', 'warn')
  } finally {
    testingSign.value = false
  }
}

async function copyMerchantPublicKey() {
  const text = String(form.value.cny.merchant.merchantPublicKey || '').trim()
  if (!text) {
    setMsg('还没有应用公钥，请先生成密钥', 'warn')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    setMsg('应用公钥已复制', 'ok')
  } catch {
    setMsg('复制失败，请手动选中公钥', 'warn')
  }
}

async function save() {
  if (form.value.cny.merchant.enabled) {
    form.value.cny.enabled = true
    fillMerchantDefaults(form.value.cny.merchant)
  }
  try {
    const res = await adminApi.payment.save(form.value)
    form.value = res.data
    fillMerchantDefaults(form.value.cny.merchant)
    const shown = []
    if (qrcodeEnabled.value) shown.push('扫码收款')
    if (merchantReady.value) shown.push('商户通道')
    setMsg(shown.length ? `充值配置已保存，前台可选择${shown.join(' / ')}` : '充值配置已保存', 'ok')
  } catch (e) {
    setMsg(e.message || '保存失败', 'warn')
  }
}

watch(() => form.value.cny.mode, (mode, prev) => {
  if (mode === 'merchant' && prev !== 'merchant') onCnyModeChange()
})

onMounted(async () => {
  await Promise.all([load(), loadGameCurrency()])
})
</script>

<template>
  <div class="pay-hub">
    <header class="pay-hub__hero">
      <div>
        <p class="pay-hub__eyebrow">Payment & FX</p>
        <h2 class="pay-hub__title">充值与汇率</h2>
        <p class="pay-hub__desc">
          USDT 链上自动到账；商户通道支付成功后自动入账；微信/支付宝扫码仍可人工确认。CNY/HKD/USD 游戏线与充值换算共用下方汇率。
        </p>
      </div>
    </header>

    <!-- 汇率（统一入口） -->
    <section class="pay-hub__panel pay-hub__panel--fx">
      <div class="pay-hub__panel-head">
        <div>
          <h3>游戏线汇率</h3>
          <p class="pay-hub__meta">
            上次同步 {{ formatRateTime(gameCurrencyForm.rateFetchedAt) }}
            <span v-if="gameCurrencyForm.rateSource"> · {{ gameCurrencyForm.rateSource }}</span>
          </p>
        </div>
        <div class="pay-hub__panel-actions">
          <button class="btn btn--ghost btn--sm" type="button" :disabled="gameCurrencySyncing" @click="syncGameCurrencyRates">
            {{ gameCurrencySyncing ? '同步中…' : '同步市场汇率' }}
          </button>
          <button class="btn btn--primary btn--sm" type="button" @click="saveGameCurrency">保存汇率</button>
        </div>
      </div>

      <div class="pay-hub__fx-grid">
        <article v-for="line in gameCurrencyForm.lines" :key="line.code" class="pay-hub__fx-card">
          <div class="pay-hub__fx-top">
            <span class="pay-hub__fx-code">{{ line.code }}</span>
            <label class="pay-hub__toggle">
              <input v-model="line.enabled" type="checkbox" />
              <span>{{ line.enabled ? '开放' : '关闭' }}</span>
            </label>
          </div>
          <p class="pay-hub__fx-name">{{ line.label }}</p>
          <p v-if="line.code !== 'USD'" class="pay-hub__fx-market">市场 {{ line.marketRate ?? '—' }}</p>
          <label class="pay-hub__field">
            <span>1 USDT =</span>
            <input
              v-model.number="line.usdtRate"
              type="number"
              min="0.0001"
              step="0.0001"
              :readonly="!line.rateManual && line.code !== 'USD'"
            />
            <span>{{ line.code }}</span>
          </label>
          <label v-if="line.code !== 'USD'" class="pay-hub__lock">
            <input v-model="line.rateManual" type="checkbox" @change="onRateManualToggle(line)" />
            <span>手动锁定</span>
          </label>
        </article>
      </div>

      <p class="pay-hub__note">
        前台展示币种（USDT 或人民币，只能选一个）请到侧栏「默认金额」设置。此处只维护汇率。
      </p>

      <p v-if="gameCurrencyMsg" class="pay-hub__toast pay-hub__toast--ok">{{ gameCurrencyMsg }}</p>
    </section>

    <div class="pay-hub__grid">
      <!-- USDT -->
      <section class="pay-hub__panel">
        <div class="pay-hub__panel-head">
          <div class="pay-hub__panel-icon pay-hub__panel-icon--usdt">₮</div>
          <div>
            <h3>USDT 充值</h3>
            <p class="pay-hub__meta">TRC20 链上转账，到账自动入账</p>
          </div>
          <label class="pay-hub__toggle pay-hub__toggle--head">
            <input v-model="form.usdt.enabled" type="checkbox" />
            <span>{{ form.usdt.enabled ? '已开启' : '已关闭' }}</span>
          </label>
        </div>
        <label class="pay-hub__field">
          <span>最低充值 (USDT)</span>
          <input v-model.number="form.usdt.minDeposit" type="number" min="1" step="1" />
        </label>
        <p class="pay-hub__note">
          收款地址：<code>PAYMENT_ADDRESS</code>（服务器 <code>.env</code>）
        </p>
      </section>

      <!-- CNY -->
      <section class="pay-hub__panel">
        <div class="pay-hub__panel-head">
          <div class="pay-hub__panel-icon pay-hub__panel-icon--cny">¥</div>
          <div>
            <h3>人民币充值</h3>
            <p class="pay-hub__meta">
              扫码支付 · 当前 1 USDT ≈ {{ cnyLine?.usdtRate ?? '—' }} CNY
              <span class="pay-hub__meta-tag">跟随游戏线汇率</span>
            </p>
          </div>
          <label class="pay-hub__toggle pay-hub__toggle--head">
            <input v-model="form.cny.enabled" type="checkbox" />
            <span>{{ form.cny.enabled ? '已开启' : '已关闭' }}</span>
          </label>
        </div>

        <div class="pay-hub__row">
          <label class="pay-hub__field">
            <span>默认方式</span>
            <select v-model="form.cny.mode" @change="onCnyModeChange">
              <option value="qrcode">扫码支付</option>
              <option value="merchant">商户通道</option>
            </select>
          </label>
          <label class="pay-hub__field">
            <span>最低到账 (USDT)</span>
            <input v-model.number="form.cny.minDeposit" type="number" min="1" step="1" />
          </label>
        </div>

        <p v-if="form.cny.mode === 'merchant' && !merchantEnabled" class="pay-hub__hint pay-hub__hint--warn">
          当前默认方式为商户通道，但未启用。请切换到「商户通道」标签并勾选启用后保存。
        </p>

        <div class="pay-hub__tabs" role="tablist" aria-label="人民币充值配置">
          <button
            type="button"
            class="pay-hub__tab"
            :class="{ 'pay-hub__tab--active': cnyConfigTab === 'qrcode' }"
            @click="cnyConfigTab = 'qrcode'"
          >
            扫码收款
            <span v-if="qrcodeEnabled" class="pay-hub__tab-badge">已开</span>
          </button>
          <button
            type="button"
            class="pay-hub__tab"
            :class="{ 'pay-hub__tab--active': cnyConfigTab === 'merchant' }"
            @click="cnyConfigTab = 'merchant'"
          >
            商户通道
            <span v-if="merchantEnabled" class="pay-hub__tab-badge">已开</span>
          </button>
        </div>

        <div v-show="cnyConfigTab === 'qrcode'">
        <div class="pay-hub__merchant-head">
          <div>
            <p class="pay-hub__section-title pay-hub__section-title--inline">收款码</p>
            <p class="pay-hub__meta">关闭总开关后前台同时隐藏微信和支付宝，收款码仍保留。</p>
          </div>
          <span class="pay-hub__status" :class="qrcodeEnabled ? 'pay-hub__status--ok' : 'pay-hub__status--muted'">
            {{ qrcodeEnabled ? '前台显示' : '前台已隐藏' }}
          </span>
        </div>
        <label class="pay-hub__lock pay-hub__lock--block">
          <input v-model="form.cny.qrcode.enabled" type="checkbox" @change="onQrcodeEnabledChange" />
          <span>前台显示扫码收款</span>
        </label>
        <div class="pay-hub__qr-grid">
          <div
            v-for="kind in ['wechat', 'alipay']"
            :key="kind"
            class="pay-hub__qr-card"
            :class="{ 'pay-hub__qr-card--muted': !qrcodeEnabled }"
          >
            <div class="pay-hub__qr-head">
              <span class="pay-hub__dot" :class="`pay-hub__dot--${kind}`" />
              <strong>{{ kind === 'wechat' ? '微信' : '支付宝' }}</strong>
              <span v-if="form.cny.qrcode[kind].payload" class="pay-hub__qr-ok">已转义</span>
              <label class="pay-hub__lock">
                <input v-model="form.cny.qrcode[kind].enabled" type="checkbox" :disabled="!qrcodeEnabled" />
                <span>{{ form.cny.qrcode[kind].enabled !== false ? '前台显示' : '已隐藏' }}</span>
              </label>
              <label class="btn btn--ghost btn--sm">
                {{ uploading === kind ? '上传中…' : '上传' }}
                <input type="file" accept="image/*" hidden @change="uploadQr(kind, $event)" />
              </label>
            </div>
            <div class="pay-hub__qr-preview">
              <img
                v-if="form.cny.qrcode[kind].url"
                :src="form.cny.qrcode[kind].url"
                :alt="kind"
                class="pay-hub__qr-img"
              />
              <span v-else class="pay-hub__qr-empty">未上传</span>
            </div>
            <input v-model="form.cny.qrcode[kind].label" type="text" placeholder="显示名称" />
          </div>
        </div>
        </div>

        <section v-show="cnyConfigTab === 'merchant'" class="pay-hub__merchant">
          <div class="pay-hub__merchant-head">
            <div>
              <p class="pay-hub__section-title pay-hub__section-title--inline">商户通道</p>
              <p class="pay-hub__meta">GlobalPay 开放平台代收：商户号、密钥、RSA 私钥均可后台修改，付款成功后自动入账</p>
            </div>
            <span class="pay-hub__status" :class="`pay-hub__status--${merchantStatus.tone}`">
              {{ merchantStatus.label }}
            </span>
          </div>

          <div class="pay-hub__hint pay-hub__hint--info">
            开启后前台会出现「商户通道」。微信 / 支付宝可在「扫码收款」用总开关一并隐藏。
            新接口按 RSA2 签名（POST form-urlencoded）。商户号即 AppId，可随时在后台改。还需填写支付方式 methodCode、RSA 私钥和平台公钥。
            接入期通道可能不返回真实收银台，上线前需运营开通商户。
          </div>

          <label class="pay-hub__lock pay-hub__lock--block">
            <input v-model="form.cny.merchant.enabled" type="checkbox" @change="onMerchantEnabledChange" />
            <span>启用商户通道</span>
          </label>

          <div class="pay-hub__merchant-grid">
            <label class="pay-hub__field">
              <span>通道名称</span>
              <input v-model="form.cny.merchant.provider" type="text" placeholder="如：GlobalPay" />
            </label>
            <label class="pay-hub__field">
              <span>商户号（AppId） <em class="pay-hub__required">必填</em></span>
              <input v-model="form.cny.merchant.merchantId" type="text" placeholder="220260806070001" autocomplete="off" />
            </label>
            <label class="pay-hub__field">
              <span>商户密钥 <em class="pay-hub__required">必填</em></span>
              <input v-model="form.cny.merchant.secretKey" type="text" placeholder="可随时修改" autocomplete="off" />
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>支付方式 methodCode <em class="pay-hub__required">必填</em></span>
              <p class="pay-hub__meta">与上游商户后台一致，不要把 USD 填进 methodCode。每条通道单独选收款币种，前台充值金额会按该币种自动换算。</p>
              <div class="pay-hub__methods">
                <div class="pay-hub__method-head">
                  <span>开</span>
                  <span>methodCode</span>
                  <span>前台名称</span>
                  <span>币种</span>
                  <span></span>
                </div>
                <div
                  v-for="(item, idx) in form.cny.merchant.methods"
                  :key="idx"
                  class="pay-hub__method-row"
                >
                  <label class="pay-hub__lock">
                    <input v-model="item.enabled" type="checkbox" />
                    <span>开</span>
                  </label>
                  <input v-model="item.code" type="text" placeholder="methodCode" autocomplete="off" />
                  <input v-model="item.label" type="text" placeholder="前台名称" autocomplete="off" />
                  <select v-model="item.currency">
                    <option v-for="opt in PAY_CURRENCY_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                  </select>
                  <button type="button" class="pay-hub__method-del" @click="removePayMethod(idx)">删除</button>
                </div>
                <div class="pay-hub__method-actions">
                  <button type="button" class="pay-hub__ghost-btn" @click="addPayMethod">添加支付方式</button>
                  <button type="button" class="pay-hub__ghost-btn" @click="fillUsdPayMethods">填入上游通道</button>
                </div>
              </div>
            </label>
            <label class="pay-hub__field">
              <span>默认下单币种</span>
              <select v-model="form.cny.merchant.payCurrency" @change="applyPayCurrencyToMethods">
                <option v-for="opt in PAY_CURRENCY_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
              <p class="pay-hub__meta">改这里会同步到下面全部通道，也可再单独改某一条</p>
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>API 地址</span>
              <input v-model="form.cny.merchant.apiUrl" type="text" placeholder="https://api.globalpayqs.com" />
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>RSA 私钥（PKCS8） <em class="pay-hub__required">必填</em></span>
              <textarea
                v-model="form.cny.merchant.privateKey"
                rows="5"
                placeholder="-----BEGIN PRIVATE KEY-----"
                autocomplete="off"
              />
              <p class="pay-hub__meta">
                私钥只在本站签名。GlobalPay 验签用的是他们后台登记的「应用公钥」。本地生成新私钥后，必须把对应公钥贴进 GlobalPay 并保存，否则会一直返回 400401 签名验证失败。不要用换钥来修回调验签（回调用的是下面的平台公钥）。
              </p>
              <div class="pay-hub__method-actions">
                <button type="button" class="pay-hub__ghost-btn" :disabled="testingSign" @click="testMerchantSign">
                  {{ testingSign ? '正在测试…' : '测试上游签名' }}
                </button>
                <button type="button" class="pay-hub__ghost-btn" :disabled="generatingKeys" @click="generateMerchantKeys">
                  {{ generatingKeys ? '正在生成…' : '重新生成私钥（需同步公钥到上游）' }}
                </button>
              </div>
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>应用公钥（交给对接人员）</span>
              <textarea
                v-model="form.cny.merchant.merchantPublicKey"
                rows="4"
                readonly
                placeholder="生成私钥后自动填入，必须整段复制到 GlobalPay 商户后台的应用公钥"
              />
              <div class="pay-hub__method-actions">
                <button type="button" class="pay-hub__ghost-btn" @click="copyMerchantPublicKey">复制应用公钥</button>
              </div>
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>平台公钥（回调验签）</span>
              <textarea
                v-model="form.cny.merchant.platformPublicKey"
                rows="4"
                placeholder="登录支付后台复制平台公钥，不填则无法自动回调入账（仍可用查询补单）"
                autocomplete="off"
              />
            </label>
            <label class="pay-hub__field pay-hub__field--full">
              <span>前台提示</span>
              <input
                v-model="form.cny.merchant.note"
                type="text"
                placeholder="用户选择商户通道时看到的说明"
              />
            </label>
          </div>

          <ul class="pay-hub__checklist">
            <li :class="{ 'is-done': merchantEnabled }">启用商户通道</li>
            <li :class="{ 'is-done': merchantIdReady }">填写商户号</li>
            <li :class="{ 'is-done': merchantSecretReady }">填写商户密钥</li>
            <li :class="{ 'is-done': merchantKeyReady }">填写 RSA 私钥</li>
            <li :class="{ 'is-done': merchantAppPubReady }">复制应用公钥给对接</li>
            <li :class="{ 'is-done': merchantMethodReady }">填写支付方式</li>
            <li :class="{ 'is-done': merchantApiReady }">填写 API 地址</li>
            <li :class="{ 'is-done': merchantPubReady }">填写平台公钥</li>
          </ul>

          <p v-if="merchantEnabled && merchantReady" class="pay-hub__hint pay-hub__hint--ok">
            配置完整，保存后用户端即可选择商户通道付款。回调地址由系统自动使用站点域名
            <code>/api/wallet/deposit/notify/globalpay</code>
            <template v-if="!merchantPubReady">；尚未填写平台公钥时，到账将依赖订单查询补单。</template>
          </p>
          <p v-else-if="merchantEnabled && !merchantReady" class="pay-hub__hint pay-hub__hint--warn">
            已启用但商户号、RSA 私钥或支付方式未填完整，保存后前台仍无法下单。
          </p>
        </section>
      </section>
    </div>

    <footer class="pay-hub__footer">
      <button class="btn btn--primary" type="button" @click="save">保存充值配置</button>
      <p v-if="msg" class="pay-hub__toast" :class="`pay-hub__toast--${msgTone}`">{{ msg }}</p>
    </footer>
  </div>
</template>

<style scoped lang="scss">
@import './admin-module.scss';

.pay-hub {
  max-width: 1080px;
  animation: adm-fade-in 0.3s ease;

  &__hero {
    margin-bottom: 20px;
  }

  &__eyebrow {
    margin: 0 0 6px;
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--adm-gold-bright, #f0c14b);
  }

  &__title {
    margin: 0 0 8px;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--adm-text, #eef1f6);
  }

  &__desc {
    margin: 0;
    max-width: 640px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--adm-text-3, #8b93a7);
  }

  &__panel {
    background: var(--adm-card, #161b24);
    border: 1px solid var(--adm-card-border, rgba(255, 255, 255, 0.07));
    border-radius: 16px;
    padding: 20px 22px;
    box-shadow: var(--adm-shadow, 0 10px 36px rgba(0, 0, 0, 0.35));

    &--fx {
      margin-bottom: 18px;
      background:
        radial-gradient(120% 80% at 100% 0%, rgba(212, 160, 23, 0.08) 0%, transparent 55%),
        var(--adm-card, #161b24);
    }
  }

  &__panel-head {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    margin-bottom: 18px;

    h3 {
      margin: 0 0 4px;
      font-size: 15px;
      font-weight: 650;
      color: var(--adm-text, #eef1f6);
    }
  }

  &__panel-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 700;
    flex-shrink: 0;

    &--usdt {
      background: rgba(38, 161, 123, 0.15);
      color: #3dd68c;
    }

    &--cny {
      background: rgba(212, 160, 23, 0.15);
      color: #f0c14b;
    }
  }

  &__panel-actions {
    margin-left: auto;
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  &__meta {
    margin: 0;
    font-size: 12px;
    color: var(--adm-text-3, #8b93a7);
  }

  &__meta-tag {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 10px;
    background: rgba(212, 160, 23, 0.12);
    color: var(--adm-gold-bright, #f0c14b);
  }

  &__grid {
    display: grid;
    grid-template-columns: 1fr 1.2fr;
    gap: 16px;

    @media (max-width: 900px) {
      grid-template-columns: 1fr;
    }
  }

  &__fx-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;

    @media (max-width: 768px) {
      grid-template-columns: 1fr;
    }
  }

  &__fx-card {
    padding: 14px;
    border-radius: 12px;
    border: 1px solid var(--adm-card-border);
    background: var(--adm-perm-bg, rgba(255, 255, 255, 0.02));
  }

  &__fx-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__fx-code {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: var(--adm-gold-bright, #f0c14b);
  }

  &__fx-name {
    margin: 6px 0 4px;
    font-size: 13px;
    color: var(--adm-text, #eef1f6);
  }

  &__fx-market {
    margin: 0 0 10px;
    font-size: 11px;
    color: var(--adm-text-3);
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
    font-size: 12px;
    color: var(--adm-text-3);

    &--inline {
      flex-direction: row;
      align-items: center;
      gap: 10px;
      margin-bottom: 0;

      select {
        max-width: 220px;
      }
    }

    span:first-child {
      font-weight: 500;
    }

    input,
    select,
    textarea {
      width: 100%;
      padding: 9px 11px;
      border-radius: 10px;
      border: 1px solid var(--adm-card-border);
      background: rgba(0, 0, 0, 0.18);
      color: var(--adm-text);
      font-size: 13px;
    }

    textarea {
      min-height: 96px;
      resize: vertical;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      line-height: 1.45;
    }
  }

  &__fx-card &__field {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: 8px;

    input {
      flex: 1;
      min-width: 72px;
    }
  }

  &__lock {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--adm-text-3);
    cursor: pointer;
    user-select: none;
  }

  &__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--adm-text-3);
    cursor: pointer;

    &--head {
      margin-left: auto;
    }
  }

  &__row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;

    @media (max-width: 520px) {
      grid-template-columns: 1fr;
    }
  }

  &__section-title {
    margin: 4px 0 10px;
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--adm-text-3);
  }

  &__tabs {
    display: flex;
    gap: 8px;
    margin: 4px 0 14px;
  }

  &__tab {
    flex: 1;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--adm-card-border);
    background: rgba(255, 255, 255, 0.03);
    color: var(--adm-text-3);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s, color 0.2s;

    &--active {
      border-color: rgba(212, 160, 23, 0.45);
      background: rgba(212, 160, 23, 0.1);
      color: var(--adm-gold-bright, #f0c14b);
    }
  }

  &__tab-badge {
    margin-left: 6px;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 650;
    background: rgba(61, 214, 140, 0.15);
    color: #8eecc0;
  }

  &__qr-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-bottom: 14px;

    @media (max-width: 520px) {
      grid-template-columns: 1fr;
    }
  }

  &__qr-card {
    padding: 12px;
    border-radius: 12px;
    border: 1px solid var(--adm-card-border);
    background: rgba(0, 0, 0, 0.12);
    display: flex;
    flex-direction: column;
    gap: 10px;

    &--muted {
      opacity: 0.55;
    }

    input[type='text'] {
      width: 100%;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--adm-card-border);
      background: rgba(0, 0, 0, 0.18);
      color: var(--adm-text);
      font-size: 12px;
    }
  }

  &__qr-head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;

    strong {
      flex: 1;
      font-size: 13px;
      min-width: 48px;
    }
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;

    &--wechat { background: #07c160; }
    &--alipay { background: #1677ff; }
  }

  &__qr-preview {
    min-height: 120px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    border: 1px dashed var(--adm-card-border);
    background: rgba(255, 255, 255, 0.02);
  }

  &__qr-empty {
    font-size: 12px;
    color: var(--adm-text-3);
  }

  &__qr-ok {
    font-size: 11px;
    font-weight: 700;
    color: #16a34a;
    flex-shrink: 0;
  }

  &__qr-img {
    max-width: 120px;
    max-height: 120px;
    border-radius: 8px;
    background: #fff;
  }

  &__details {
    summary {
      cursor: pointer;
      font-size: 12px;
      color: var(--adm-text-3);
      padding: 8px 0;
      list-style: none;

      &::-webkit-details-marker { display: none; }
    }
  }

  &__details-body {
    padding-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__note {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--adm-text-3);

    code {
      font-size: 10px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.06);
    }
  }

  &__footer {
    position: sticky;
    bottom: 0;
    margin-top: 18px;
    padding: 14px 0 4px;
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    background: linear-gradient(180deg, transparent, var(--adm-bg, #0f1218) 28%);
  }

  &__toast {
    margin: 0;
    font-size: 12px;
    color: var(--adm-text-3);

    &--ok { color: #3dd68c; }
    &--warn { color: #f0a030; }
    &--info { color: #6eb5ff; }
  }

  &__hint {
    margin: 0 0 12px;
    padding: 10px 12px;
    border-radius: 10px;
    font-size: 12px;
    line-height: 1.55;
    color: var(--adm-text-3);
    border: 1px solid var(--adm-card-border);
    background: rgba(255, 255, 255, 0.03);

    &--info {
      border-color: rgba(110, 181, 255, 0.25);
      background: rgba(110, 181, 255, 0.08);
      color: #b8d4ff;
    }

    &--warn {
      border-color: rgba(240, 160, 48, 0.3);
      background: rgba(240, 160, 48, 0.08);
      color: #f0c878;
    }

    &--ok {
      border-color: rgba(61, 214, 140, 0.25);
      background: rgba(61, 214, 140, 0.08);
      color: #8eecc0;
    }
  }

  &__merchant {
    margin-top: 4px;
    padding: 14px;
    border-radius: 12px;
    border: 1px solid rgba(212, 160, 23, 0.22);
    background: rgba(212, 160, 23, 0.05);
  }

  &__merchant-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }

  &__section-title--inline {
    margin-bottom: 4px;
  }

  &__status {
    flex-shrink: 0;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 650;

    &--muted {
      background: rgba(255, 255, 255, 0.06);
      color: var(--adm-text-3);
    }

    &--warn {
      background: rgba(240, 160, 48, 0.15);
      color: #f0c878;
    }

    &--info {
      background: rgba(110, 181, 255, 0.12);
      color: #9ec8ff;
    }

    &--ok {
      background: rgba(61, 214, 140, 0.12);
      color: #8eecc0;
    }
  }

  &__lock--block {
    display: flex;
    margin: 10px 0 12px;
    font-size: 13px;
    color: var(--adm-text);
  }

  &__merchant-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 12px;

    @media (max-width: 640px) {
      grid-template-columns: 1fr;
    }
  }

  &__field--full {
    grid-column: 1 / -1;
  }

  &__methods {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }

  &__method-head,
  &__method-row {
    display: grid;
    grid-template-columns: auto minmax(90px, 1.2fr) minmax(80px, 1fr) 88px auto;
    gap: 8px;
    align-items: center;
  }

  &__method-head {
    font-size: 11px;
    color: var(--adm-text-3);
    padding: 0 2px;
  }

  &__method-row {
    input[type='text'],
    select {
      height: 36px;
      padding: 0 10px;
      border: 1px solid var(--adm-border, #e5e7eb);
      border-radius: 8px;
      background: #fff;
    }
  }

  &__method-del,
  &__ghost-btn {
    height: 36px;
    padding: 0 10px;
    border: 1px solid var(--adm-border, #e5e7eb);
    border-radius: 8px;
    background: #fff;
    cursor: pointer;
  }

  &__method-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__required {
    font-style: normal;
    font-size: 10px;
    color: #f0a030;
    margin-left: 4px;
  }

  &__checklist {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 12px;

    @media (max-width: 640px) {
      grid-template-columns: 1fr;
    }

    li {
      font-size: 11px;
      color: var(--adm-text-3);
      padding-left: 18px;
      position: relative;

      &::before {
        content: '○';
        position: absolute;
        left: 0;
        color: var(--adm-text-3);
      }

      &.is-done {
        color: #8eecc0;

        &::before {
          content: '✓';
          color: #3dd68c;
        }
      }
    }
  }
}
</style>
