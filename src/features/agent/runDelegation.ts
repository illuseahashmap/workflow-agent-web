import type { AgentRun, AgentRunDetail } from './types'

export function isChild(run: AgentRun | undefined) {
  return Boolean(run?.parentRunId || run?.triggerType === 'DELEGATED')
}

export function graphRun(detail: AgentRunDetail) {
  return (
    detail.run.executionBackend === 'LANGGRAPH' ||
    !!detail.graphTrace ||
    !!detail.children?.length ||
    isChild(detail.run)
  )
}

export function terminalRecovery(detail?: AgentRunDetail) {
  if (
    !detail ||
    isChild(detail.run) ||
    detail.run.processInstanceId ||
    !['FAILED', 'TIMED_OUT', 'CANCELLED'].includes(detail.run.status)
  )
    return 'none'
  return graphRun(detail) ? 'new-test' : 'retry'
}

export function runRefreshInterval(detail?: AgentRunDetail) {
  if (!detail) return false
  if (['QUEUED', 'RUNNING'].includes(detail.run.status)) return 1000
  // Pausing does not freeze a graph deadline. Root cancellation can also finish before its child.
  if (
    graphRun(detail) &&
    (detail.run.status === 'PAUSED' ||
      detail.children?.some((child) => ['QUEUED', 'RUNNING', 'PAUSED'].includes(child.status)))
  )
    return 5000
  return false
}
