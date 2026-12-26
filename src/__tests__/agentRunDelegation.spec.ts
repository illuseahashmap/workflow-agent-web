import { describe, expect, it } from 'vitest'
import { terminalRecovery, runRefreshInterval } from '@/features/agent/runDelegation'
import { getAgentErrorPresentation } from '@/features/agent/errorPresentation'
import type { AgentRun, AgentRunDetail } from '@/features/agent/types'

function detail(run: Partial<AgentRun> = {}): AgentRunDetail {
  return {
    run: {
      id: 1,
      agentName: '工单预检',
      agentCode: 'support',
      agentVersion: 2,
      status: 'FAILED',
      createdAt: '',
      updatedAt: '',
      deadlineAt: '',
      ...run,
    },
    payload: {},
    attempts: [],
    steps: [],
    modelInvocations: [],
    checkpoints: [],
    stateHistory: [],
    recoveryDecisions: [],
  }
}

describe('operator actions for graph and native runs', () => {
  it('never exposes the native retry path on graph, child or workflow runs', () => {
    expect(terminalRecovery(detail())).toBe('retry')
    expect(terminalRecovery(detail({ executionBackend: 'NATIVE', status: 'TIMED_OUT' }))).toBe(
      'retry',
    )
    expect(terminalRecovery(detail({ executionBackend: 'LANGGRAPH' }))).toBe('new-test')
    expect(terminalRecovery(detail({ triggerType: 'DELEGATED' }))).toBe('none')
    expect(terminalRecovery(detail({ parentRunId: 7 }))).toBe('none')
    expect(
      terminalRecovery(detail({ processInstanceId: 'flow-1', executionBackend: 'LANGGRAPH' })),
    ).toBe('none')
    expect(terminalRecovery(detail({ status: 'SUCCEEDED' }))).toBe('none')
    const legacy = detail()
    legacy.graphTrace = {
      source: 'LANGGRAPH_GOVERNED_LEDGER',
      steps: [],
      recovery: [],
      models: [],
      checkpointSummaries: [],
    }
    expect(terminalRecovery(legacy)).toBe('new-test')
    expect(terminalRecovery({ ...detail(), children: [detail({ parentRunId: 1 }).run] })).toBe(
      'new-test',
    )
  })
  it('keeps paused graph runs and pending child stops observable until completion', () => {
    expect(runRefreshInterval(detail({ status: 'PAUSED', executionBackend: 'LANGGRAPH' }))).toBe(
      5000,
    )
    expect(runRefreshInterval(detail({ status: 'RUNNING' }))).toBe(1000)
    const root = detail({ status: 'CANCELLED' })
    root.children = [detail({ parentRunId: 1, status: 'RUNNING' }).run]
    expect(runRefreshInterval(root)).toBe(5000)
    root.children[0]!.status = 'CANCELLED'
    expect(runRefreshInterval(root)).toBe(false)
  })
  it('distinguishes field mismatch, refusal, revocation, timeout and exhausted budget', () => {
    const labels = [
      'GRAPH_DELEGATION_RESULT_CONFLICT',
      'GRAPH_DELEGATION_EXHAUSTED',
      'AGENT_DELEGATION_OUTCOME_BLOCKED',
      'AGENT_DELEGATION_BUDGET_EXHAUSTED',
      'GRAPH_DELEGATION_REVOKED',
      'AGENT_DEADLINE_EXCEEDED',
    ].map((code) => getAgentErrorPresentation(code)?.title)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels).not.toContain('Agent 执行未完成')
  })
})
