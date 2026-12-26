import { describe, expect, it } from 'vitest'
import { budgetMatches, parseTokenLimit, parseYuan, yuan } from '@/features/agent/familyBudget'
import { getAgentErrorPresentation } from '@/features/agent/errorPresentation'

describe('model family budget', () => {
  it('converts exact decimal amounts without floating point rounding', () => {
    for (const amount of [1, 7, 1001, 567891, 999999999999, 1000000000000]) {
      expect(parseYuan(yuan(amount))).toBe(amount)
    }
    expect(parseYuan('1.1')).toBe(1100000)
    expect(yuan(1000000)).toBe('1.00')
    expect(yuan(0)).toBe('0.00')
    expect(yuan(Number.NaN)).toBe('—')
    expect(yuan(Number.MAX_SAFE_INTEGER + 1)).toBe('—')
  })
  it('rejects inexact, non-decimal and out-of-range limits', () => {
    for (const invalid of ['0', '-1', '+100', '01', '1e6', '1.2.1', '', '1,000']) {
      expect(parseYuan(invalid)).toBeUndefined()
      expect(parseTokenLimit(invalid)).toBeUndefined()
    }
    for (const invalid of ['1000000.000001', '0.0000001', '.01', '1.']) {
      expect(parseYuan(invalid)).toBeUndefined()
    }
    expect(parseTokenLimit('1000000000000')).toBe(1000000000000)
    expect(parseTokenLimit('1000000000001')).toBeUndefined()
    expect(parseTokenLimit('10.0')).toBeUndefined()
  })
  it('detects older servers silently dropping a requested cap', () => {
    const caps = { enabled: true, maxTokens: 10, maxCostMicros: 2 } as const
    expect(budgetMatches()).toBe(true)
    expect(budgetMatches(caps, caps)).toBe(true)
    expect(budgetMatches(caps)).toBe(false)
    expect(budgetMatches(caps, { ...caps, maxCostMicros: 1 })).toBe(false)
    expect(budgetMatches(undefined, caps)).toBe(false)
    expect(budgetMatches({ enabled: false }, caps)).toBe(false)
    expect(budgetMatches({ enabled: false })).toBe(true)
  })
  it('distinguishes family exhaustion and conflicts from retryable provider errors', () => {
    for (const reason of ['TOKEN_LIMIT', 'COST_LIMIT', 'PRICE_INVALID', 'USAGE_CONFLICT']) {
      const result = getAgentErrorPresentation('GRAPH_FAMILY_' + reason)
      expect(result?.title).toContain('整组')
      expect(result?.action).not.toBe('RETRY_PROVIDER')
    }
  })
})
