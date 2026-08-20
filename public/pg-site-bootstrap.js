/** 在 Vue 加载前注入：修正 API 返回的 localhost 邀请链接（兼容 PWA 旧缓存 JS） */
(function bootstrapPublicSiteUrl() {
  var SITE = window.__PG_PUBLIC_SITE_URL__ || 'https://pginssollweb.cc'
  window.__PG_PUBLIC_SITE_URL__ = SITE

  var LOCAL_RE = /https?:\/\/(localhost|127\.0\.0\.1):5180/g

  function rewritePayload(json) {
    if (!json || !json.data || !SITE) return json
    if (json.data.link && LOCAL_RE.test(json.data.link)) {
      json.data.link = json.data.link.replace(LOCAL_RE, SITE)
      LOCAL_RE.lastIndex = 0
    }
    if (json.data.publicSiteUrl && LOCAL_RE.test(json.data.publicSiteUrl)) {
      json.data.publicSiteUrl = json.data.publicSiteUrl.replace(LOCAL_RE, SITE)
      LOCAL_RE.lastIndex = 0
    }
    return json
  }

  function shouldPatchUrl(url) {
    return /\/api\/(referral\/link|site\/config)(?:\?|$)/.test(String(url || ''))
  }

  function patchXhrResponse(xhr) {
    if (!shouldPatchUrl(xhr.__pgUrl)) return
    try {
      var json = JSON.parse(xhr.responseText)
      var next = rewritePayload(json)
      if (next !== json) {
        var body = JSON.stringify(next)
        Object.defineProperty(xhr, 'responseText', { configurable: true, value: body })
        Object.defineProperty(xhr, 'response', { configurable: true, value: body })
      }
    } catch (_) { /* ignore */ }
  }

  var origOpen = XMLHttpRequest.prototype.open
  var origSend = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function(method, url) {
    this.__pgUrl = url
    return origOpen.apply(this, arguments)
  }
  XMLHttpRequest.prototype.send = function() {
    this.addEventListener('load', function() { patchXhrResponse(this) })
    return origSend.apply(this, arguments)
  }

  if (window.fetch) {
    var origFetch = window.fetch
    window.fetch = function(input, init) {
      return origFetch.call(this, input, init).then(function(res) {
        var url = typeof input === 'string' ? input : (input && input.url) || ''
        if (!shouldPatchUrl(url)) return res
        return res.clone().json().then(function(json) {
          return new Response(JSON.stringify(rewritePayload(json)), {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers,
          })
        }).catch(function() { return res })
      })
    }
  }

  function fixInviteDom() {
    if (!SITE) return
    var re = /https?:\/\/(localhost|127\.0\.0\.1):5180(\/register\?code=[^"'\s<]+)/ig
    document.querySelectorAll('code,.invite-hub__link-field').forEach(function(el) {
      var t = el.textContent || ''
      if (re.test(t)) {
        el.textContent = t.replace(re, SITE + '$2')
        re.lastIndex = 0
      }
    })
  }

  document.addEventListener('DOMContentLoaded', fixInviteDom)
  new MutationObserver(fixInviteDom).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
  })
})()
