import type { WorkflowAuditEvent } from './api'
import type { StatusPresentation } from '@/utils/status'

export const assignmentEvents = [
  { code: 'ASSIGNMENT_RULE_MATCHED', label: '派单规则命中' },
  { code: 'ASSIGNMENT_FALLBACK_SELECTED', label: '派单兜底选择' },
] as const

const targets = new Map<string, StatusPresentation>([
  ['ASSIGNEE', { label: '处理人', tone: 'success' }],
  ['CANDIDATE_USER', { label: '候选人', tone: 'success' }],
  ['CANDIDATE_GROUP', { label: '候选组', tone: 'success' }],
  ['COUNTERSIGN_USER', { label: '会签人', tone: 'success' }],
])

const fallbacks = new Map<string, StatusPresentation>([
  ['TO_ASSIGNEE', { label: '兜底处理人', tone: 'warning' }],
  ['PERSONNEL', { label: '业务人员解析', tone: 'warning' }],
  ['AUTO_COMPLETE', { label: '已选自动完成', tone: 'warning' }],
  ['AUTO_REJECT', { label: '已选自动驳回', tone: 'warning' }],
])

function ruleFromReason(reason: string | null) {
  if (!reason) return null
  try {
    const data: unknown = JSON.parse(reason)
    if (
      data &&
      typeof data === 'object' &&
      'ruleId' in data &&
      'version' in data &&
      'priority' in data
    ) {
      const { ruleId, version, priority } = data
      if (
        typeof ruleId === 'number' &&
        Number.isSafeInteger(ruleId) &&
        ruleId > 0 &&
        typeof version === 'number' &&
        Number.isSafeInteger(version) &&
        version > 0 &&
        typeof priority === 'number' &&
        Number.isSafeInteger(priority)
      ) {
        return { ruleId, version, priority }
      }
    }
  } catch {
    // Historical reasons may be plain text. Preserve the original instead of guessing a rule.
  }
  return null
}

export function assignmentAudit(
  row: Pick<WorkflowAuditEvent, 'eventType' | 'nextState' | 'reason'>,
) {
  const event = assignmentEvents.find(({ code }) => code === row.eventType)
  if (!event) return null
  const fallback = event.code === 'ASSIGNMENT_FALLBACK_SELECTED'
  const target = (fallback ? fallbacks : targets).get(row.nextState ?? '')
  let explanation = ''
  if (fallback && (row.nextState === 'AUTO_COMPLETE' || row.nextState === 'AUTO_REJECT')) {
    explanation = '自动处理指令已入队。请查看同一流程实例后续的任务事件，确认实际执行结果。'
  } else if (fallback && row.nextState === 'PERSONNEL') {
    explanation = '规则未提供可用人员，系统改从业务人员解析器获取派单对象。'
  } else if (fallback && row.nextState === 'TO_ASSIGNEE') {
    explanation = '节点尚未分配处理人，系统按空人员策略选择兜底处理人。'
  }
  return { label: event.label, target, rule: ruleFromReason(row.reason), explanation }
}
