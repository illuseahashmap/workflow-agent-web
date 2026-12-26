import type { FamilyBudget } from './types'

const MAX_LIMIT = 1_000_000_000_000

function validLimit(n: number) {
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_LIMIT
}

export function parseTokenLimit(input: string) {
  const digits = input.trim()
  if (!/^[1-9]\d{0,12}$/.test(digits)) return
  const n = Number(digits)
  if (validLimit(n)) return n
}

export function parseYuan(input: string) {
  const value = input.trim()
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,6})?$/.test(value)) return
  const [whole, decimal = ''] = value.split('.')
  // Convert once from digits. Multiplying a floating-point amount can round down a micro-yuan.
  const n = Number(whole + decimal.padEnd(6, '0'))
  if (validLimit(n)) return n
}

export function yuan(micros: number) {
  if (!Number.isSafeInteger(micros) || micros < 0) return '—'
  const raw = String(micros).padStart(7, '0')
  const decimal = raw.slice(-6).replace(/0+$/, '').padEnd(2, '0')
  return raw.slice(0, -6) + '.' + decimal
}

export function budgetMatches(requested?: FamilyBudget, saved?: FamilyBudget) {
  if (!requested?.enabled) return !saved?.enabled
  return (
    saved?.enabled === true &&
    saved.maxTokens === requested.maxTokens &&
    saved.maxCostMicros === requested.maxCostMicros
  )
}
