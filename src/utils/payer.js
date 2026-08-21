export function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '')
}

export function needsPayerBind(user) {
  return digitsOnly(user?.phone || user?.payerPhone).length < 8
}

export function isPayerBindError(message) {
  const s = String(message || '')
  return /绑定手机号|请填写有效手机号|user mobile number|first name|last name/i.test(s)
}
