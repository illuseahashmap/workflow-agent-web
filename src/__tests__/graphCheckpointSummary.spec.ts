import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ElementPlus from 'element-plus'
import StatusBadge from '@/components/StatusBadge.vue'
import GraphCheckpointSummary from '@/features/agent/components/GraphCheckpointSummary.vue'
import GraphStepDetail from '@/features/agent/components/GraphStepDetail.vue'
import { formatDateTime } from '@/utils/format'

describe('graph details presentation', () => {
  it('labels checkpoint fields, uses shared status badges and preserves zero counts', () => {
    const checkpoint = {
      generation: 1,
      dispatchStatus: 'ACKNOWLEDGED',
      completionStatus: 'COMMITTED',
      completionReason: 'ACCEPTED',
      completedAt: '2026-11-29T11:30:52.027Z',
      checkpointId: 'checkpoint-id',
      observedStatus: 'CANDIDATE_READY',
      completionFailures: 0,
    }
    const wrapper = mount(GraphCheckpointSummary, {
      props: { checkpoint },
      global: { plugins: [ElementPlus] },
    })
    expect(wrapper.findAll('dt').map((x) => x.text())).toContain('交接状态')
    expect(wrapper.findAllComponents(StatusBadge)).toHaveLength(4)
    expect(wrapper.find('dl').text()).toContain('已确认接收')
    expect(wrapper.find('dl').text()).not.toContain('ACKNOWLEDGED')
    expect(wrapper.find('time').text()).toBe(formatDateTime(checkpoint.completedAt))
    expect(wrapper.findAll('dd').slice(-1)[0]?.text()).toBe('0')
    expect(wrapper.find('details').attributes('open')).toBeUndefined()
  })
  it('distinguishes a missing step response from a truncated response', () => {
    const wrapper = mount(GraphStepDetail, {
      props: {
        step: {
          operationId: 'tool-1',
          type: 'ARGUMENTS',
          detailJson: '{"query":"升级流程"}',
          detailTruncated: true,
        },
      },
      global: { plugins: [ElementPlus] },
    })
    expect(wrapper.text()).toContain('调用参数')
    expect(wrapper.text()).toContain('升级流程')
    expect(wrapper.text()).toContain('16,384')
  })
})
