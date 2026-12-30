import { describe, expect, it } from 'vitest'
import { outcome, summary, type Review } from '@/features/operations/reviews'
const sample: Review = {
  run: '7',
  agent: 'buy',
  original: 1,
  reason: 'AGENT_ERROR',
  expected: 'REJECT',
  fixture: '{}',
  draft: 2,
  candidate: '12',
  provider: 'test',
  mode: 'MODEL_ONLY',
  actual: 'REJECT',
  revision: 1,
  provider_revision: 1,
}
describe('回归提示', () => {
  it('区分未验证、无效决策和不一致', () => {
    expect(outcome({ ...sample, actual: null })).toBe('待验证')
    expect(outcome({ ...sample, actual: 'INVALID' })).toBe('决策格式无效')
    expect(outcome({ ...sample, actual: 'APPROVE' })).toBe('不通过')
  })
  it('按 Agent 和草稿编号隔离结果，忽略仅归类的记录', () => {
    expect(
      summary([sample, { ...sample, agent: 'pay' }, { ...sample, expected: null }], 'buy', '12'),
    ).toContain('1/1')
    expect(summary([sample], 'buy', '13')).toContain('0/1')
    expect(summary([{ ...sample, mode: 'PLATFORM_AGENT' }], 'buy', '12')).toContain('0/1')
  })
})
