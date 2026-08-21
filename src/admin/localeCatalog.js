/** 后台内容编辑用的语言目录；接口失败时仍保证巴西葡语可配置 */
export const ADMIN_LOCALE_CATALOG = [
  { code: 'pt-BR', label: 'Português (Brasil)', enabled: true },
  { code: 'zh-CN', label: '简体中文', enabled: true },
  { code: 'en-US', label: 'English', enabled: true },
]

export function resolveAdminLanguages(payload) {
  const fromApi = Array.isArray(payload?.languages) ? payload.languages : []
  const mapped = fromApi
    .map((lang) => ({
      code: String(lang?.code || lang?.id || ''),
      label: String(lang?.label || lang?.code || lang?.id || ''),
      enabled: lang?.enabled !== false,
    }))
    .filter((lang) => lang.code)
  if (!mapped.some((lang) => lang.code === 'pt-BR')) {
    return ADMIN_LOCALE_CATALOG.map((item) => {
      const hit = mapped.find((lang) => lang.code === item.code)
      return hit || { ...item }
    })
  }
  return mapped
}
