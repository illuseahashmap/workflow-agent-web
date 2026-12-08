import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ElementPlus from 'element-plus'
import GraphCheckpointHistory from '@/features/agent/components/GraphCheckpointHistory.vue'
import { agentRunApi } from '@/features/agent/api'
import type { GraphCheckpointPage } from '@/features/agent/types'

vi.mock('@/features/agent/api', () => ({
  agentRunApi: { graphCheckpoints: vi.fn<typeof agentRunApi.graphCheckpoints>() },
}))
const read = vi.mocked(agentRunApi.graphCheckpoints)
const page = (id: string, nextCursor: string | null = null): GraphCheckpointPage => ({
  availability: 'AVAILABLE',
  nextCursor,
  items: [
    {
      checkpointId: id,
      parentCheckpointId: null,
      createdAt: null,
      step: 1,
      status: 'RUNNING',
      source: 'loop',
      stateJson: '{"model_calls":1}',
      truncated: false,
      nodes: [],
      nextNodes: ['invoke_gateway'],
      pendingTasks: [],
    },
  ],
})
const mountHistory = () =>
  mount(GraphCheckpointHistory, { props: { runId: 69 }, global: { plugins: [ElementPlus] } })

describe('checkpoint history', () => {
  beforeEach(() => read.mockReset())
  it('loads older pages and exposes snapshot detail without replay', async () => {
    read.mockResolvedValueOnce(page('new', 'new')).mockResolvedValueOnce(page('old'))
    const wrapper = mountHistory()
    await flushPromises()
    expect(wrapper.text()).toContain('还有更早记录')
    const more = wrapper.findAll('button').find((b) => b.text() === '加载更早记录')!
    await more.trigger('click')
    await flushPromises()
    expect(read).toHaveBeenLastCalledWith(69, 'new')
    expect(wrapper.text()).toContain('已加载 2 条，已到最早检查点')
    await wrapper.find('.el-table__expand-icon').trigger('click')
    expect(wrapper.text()).toContain('当时的图状态')
    expect(wrapper.text()).toContain('invoke_gateway')
  })
  it('does not render an unavailable service as an empty history and permits retry', async () => {
    read
      .mockResolvedValueOnce({ availability: 'UNAVAILABLE', items: [], nextCursor: null })
      .mockResolvedValueOnce(page('recovered'))
    const wrapper = mountHistory()
    await flushPromises()
    expect(wrapper.text()).toContain('暂时无法读取')
    expect(wrapper.text()).not.toContain('尚未产生检查点')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('recovered')
    expect(wrapper.text()).not.toContain('暂时无法读取')
  })
  it('ignores a stale response after switching runs', async () => {
    let resolveOld!: (value: GraphCheckpointPage) => void
    read
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve
          }),
      )
      .mockResolvedValueOnce(page('current-run'))
    const wrapper = mountHistory()
    await wrapper.setProps({ runId: 70 })
    await flushPromises()
    resolveOld(page('old-run'))
    await flushPromises()
    expect(wrapper.text()).toContain('current-run')
    expect(wrapper.text()).not.toContain('old-run')
  })
})
