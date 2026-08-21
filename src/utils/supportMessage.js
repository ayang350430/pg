/** Stored in support_messages.content so every client can translate. */
export const SUPPORT_MSG = {
  welcome: 'i18n:support.welcome',
  closed: 'i18n:support.closed',
}

const WELCOME_TEXTS = new Set([
  SUPPORT_MSG.welcome,
  '已接入在线客服，请描述您的问题，客服会尽快回复。',
  '已接入在线客服。请描述您的问题，客服会尽快回复。',
])

const CLOSED_TEXTS = new Set([
  SUPPORT_MSG.closed,
  '客服已结束本次会话。如需继续请重新发起在线咨询。',
])

export function supportMessageI18nKey(content) {
  const text = String(content || '').trim()
  if (WELCOME_TEXTS.has(text)) return 'supportWidget.welcome'
  if (CLOSED_TEXTS.has(text)) return 'supportWidget.closedByAgent'
  return ''
}

export function displaySupportMessage(content, translate) {
  const key = supportMessageI18nKey(content)
  if (key && typeof translate === 'function') return translate(key)
  return String(content || '')
}

/** 后台客服台固定中文 */
export function displaySupportMessageAdmin(content) {
  return displaySupportMessage(content, (key) => {
    if (key === 'supportWidget.welcome') {
      return '已接入在线客服，请描述您的问题，客服会尽快回复。'
    }
    if (key === 'supportWidget.closedByAgent') {
      return '客服已结束本次会话。如需继续请重新发起在线咨询。'
    }
    return key
  })
}
