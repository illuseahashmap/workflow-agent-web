import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ElementPlus from 'element-plus'
import GraphRunTrace from '@/features/agent/components/GraphRunTrace.vue'
import type { AgentRunDetail } from '@/features/agent/types'

describe('graph run trace', () => {
  it('uses graph counts instead of empty native records and identifies checkpoint scope', async () => {
    const detail = {
      run: { id: 69 },
      payload: {},
      attempts: [{ attemptNo: 1, status: 'SUCCEEDED' }],
      stateHistory: [],
      steps: [],
      checkpoints: [],
      modelInvocations: [],
      recoveryDecisions: [],
      graphTrace: {
        source: 'LANGGRAPH_GOVERNED_LEDGER',
        models: [
          {
            ordinal: 1,
            operationId: 'model:one',
            status: 'RETURNED',
            physicalCalls: 1,
            inputTokens: 42,
            outputTokens: 10,
          },
        ],
        steps: [
          {
            operationId: 'tool:one',
            type: 'TOOL_RECEIPT',
            tool: 'knowledge_search',
            status: 'RECEIPT_STORED',
          },
        ],
        checkpointSummaries: [{ checkpointId: 'actual-checkpoint', generation: 2 }],
        recovery: [{ type: 'RESUME', reason: 'operator resumed' }],
      },
    } as unknown as AgentRunDetail
    const wrapper = mount(GraphRunTrace, { props: { detail }, global: { plugins: [ElementPlus] } })
    await flushPromises()
    expect(wrapper.text()).toContain('模型调用 (1)')
    expect(wrapper.text()).toContain('执行步骤 (2)')
    expect(wrapper.text()).toContain('检查点历史')
    expect(wrapper.text()).toContain('恢复记录 (1)')
    expect(wrapper.text()).not.toContain('本页未读取该历史')
    expect(wrapper.text()).toContain('模型已返回')
    expect(wrapper.text()).not.toContain('模型调用 (0)')
  })
})
