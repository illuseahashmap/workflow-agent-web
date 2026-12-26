import { describe, expect, it } from 'vitest'
import { assignmentAudit } from '@/features/operations/assignmentAudit'

const match = {
  eventType: 'ASSIGNMENT_RULE_MATCHED',
  nextState: 'CANDIDATE_GROUP',
  reason: '{"ruleId":123,"version":2,"priority":0}',
}

describe('assignment audit presentation', () => {
  it('decodes the rule frozen at decision time and preserves zero priority', () => {
    expect(assignmentAudit(match)).toMatchObject({
      label: '派单规则命中',
      target: { label: '候选组', tone: 'success' },
      rule: { ruleId: 123, version: 2, priority: 0 },
    })
  })

  it.each([
    null,
    'legacy reason',
    '{',
    'null',
    '{"ruleId":1}',
    '{"ruleId":9007199254740993,"version":1,"priority":5}',
  ])('does not invent metadata for an incomplete or unsafe reason %s', (reason) =>
    expect(assignmentAudit({ ...match, reason })?.rule).toBeNull(),
  )

  it.each(['AUTO_COMPLETE', 'AUTO_REJECT'])('shows %s as queued, not executed', (nextState) => {
    const item = assignmentAudit({
      eventType: 'ASSIGNMENT_FALLBACK_SELECTED',
      nextState,
      reason: null,
    })
    expect(item?.target?.label).toContain('已选')
    expect(item?.explanation).toContain('已入队')
  })

  it('recognizes fallback personnel without relabeling unrelated audit events or new codes', () => {
    expect(
      assignmentAudit({
        ...match,
        eventType: 'ASSIGNMENT_FALLBACK_SELECTED',
        nextState: 'PERSONNEL',
      })?.explanation,
    ).toContain('业务人员解析器')
    expect(assignmentAudit({ ...match, eventType: 'TASK_APPROVED' })).toBeNull()
    expect(assignmentAudit({ ...match, nextState: 'FUTURE_STATE' })?.target).toBeUndefined()
  })
})
