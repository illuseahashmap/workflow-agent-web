export type StatusTone = 'primary' | 'success' | 'warning' | 'danger' | 'info'

export interface StatusPresentation {
  label: string
  tone: StatusTone
}

const STATUS_PRESENTATIONS: Record<string, StatusPresentation> = {
  ENABLED: { label: '启用', tone: 'success' },
  DISABLED: { label: '停用', tone: 'info' },
  DRAFT: { label: '草稿', tone: 'warning' },
  PUBLISHED: { label: '已发布', tone: 'success' },
  DEPLOYED: { label: '已部署', tone: 'success' },
  QUEUED: { label: '排队中', tone: 'primary' },
  PENDING: { label: '待执行', tone: 'info' },
  ACTIVE: { label: '待处理', tone: 'primary' },
  RUNNING: { label: '运行中', tone: 'primary' },
  PAUSED: { label: '已暂停', tone: 'warning' },
  SUCCEEDED: { label: '成功', tone: 'success' },
  SUCCESS: { label: '成功', tone: 'success' },
  COMPLETED: { label: '已完成', tone: 'success' },
  TERMINATED: { label: '已终止', tone: 'info' },
  ASSIGNED: { label: '已分配', tone: 'info' },
  NOT_DISCOVERED: { label: '未发现', tone: 'info' },
  FAILED: { label: '失败', tone: 'danger' },
  TIMED_OUT: { label: '已超时', tone: 'danger' },
  CANCELLED: { label: '已取消', tone: 'info' },
  SKIPPED: { label: '已跳过', tone: 'info' },
  EMPTY: { label: '空结果', tone: 'warning' },
  PARTIAL: { label: '部分完成', tone: 'warning' },
  REJECTED: { label: '已拒绝', tone: 'danger' },
  WAITING_FOR_REVIEW: { label: '等待人工', tone: 'warning' },
  RETRYING: { label: '已安排重试', tone: 'primary' },
  DECIDED: { label: '已决策', tone: 'success' },
  WAIT_FOR_REVIEW: { label: '等待人工', tone: 'warning' },
  RETRY_SCHEDULED: { label: '已安排重试', tone: 'primary' },
  DECISION_RECORDED: { label: '已记录', tone: 'info' },
  ACKNOWLEDGED: { label: '已确认接收', tone: 'primary' },
  COMMITTED: { label: '已提交交接', tone: 'success' },
  CANDIDATE_READY: { label: '候选结果就绪', tone: 'primary' },
  RETURNED: { label: '模型已返回', tone: 'info' },
  AWAITING_RESPONSE: { label: '尚无持久响应', tone: 'warning' },
  PREPARED: { label: '已记录意图', tone: 'info' },
  RECEIPT_STORED: { label: '回执已保存', tone: 'info' },
  WAITING_HANDOFF: { label: '等待交接', tone: 'info' },
  IN_PROGRESS: { label: '处理中', tone: 'primary' },
  NOT_APPLICABLE: { label: '不适用', tone: 'warning' },
  UNVERIFIED: { label: '未核实', tone: 'warning' },
  RECEIPT_PENDING: { label: '回执未保存', tone: 'info' },
  ACCEPTED: { label: '校验通过', tone: 'success' },
  STORED: { label: '已保存', tone: 'info' },
  RESPONSE_STORED: { label: '响应已保存', tone: 'success' },
  ASSEMBLED_DELIVERY_UNKNOWN: { label: '已装配，送达未确认', tone: 'warning' },
  ASSEMBLED_NOT_VERIFIED: { label: '已装配，尚未核实', tone: 'info' },
  RESOLVED_BY_RULE: { label: '规则核对通过', tone: 'success' },
  REQUIRES_REVIEW: { label: '待人工核查', tone: 'warning' },
  MEMORY_LIMIT: { label: '记忆探索额度耗尽', tone: 'warning' },
  CONTEXT_DENIED: { label: '上下文空间不足', tone: 'warning' },
  NO_MATCH: { label: '本次查询未命中', tone: 'info' },
  INDEX_LIMIT_EXCEEDED: { label: '历史索引规模超限', tone: 'warning' },
  READY: { label: '待领取', tone: 'primary' },
  CLAIMED: { label: '已领取', tone: 'primary' },
  DEFERRED: { label: '已延后', tone: 'warning' },
  WAITING: { label: '等待中', tone: 'warning' },
  BLOCKED: { label: '交接受阻', tone: 'danger' },
  DISCARDED: { label: '已丢弃', tone: 'info' },
  STOPPED: { label: '已停止', tone: 'warning' },
  UNKNOWN: { label: '未知', tone: 'info' },
}

export function getStatusPresentation(status: string | boolean): StatusPresentation {
  const normalized = typeof status === 'boolean' ? (status ? 'ENABLED' : 'DISABLED') : status
  return STATUS_PRESENTATIONS[normalized] ?? { label: normalized || '未知', tone: 'info' }
}

export function getStatusLabel(status: string | boolean) {
  return getStatusPresentation(status).label
}
