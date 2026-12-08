import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RunSnapshot from '@/features/agent/components/RunSnapshot.vue'

describe('RunSnapshot', () => {
  it('renders nested business JSON as readable fields and keeps the raw envelope', () => {
    const snapshot = JSON.stringify({
      content: JSON.stringify({
        decision: 'NEED_INFORMATION',
        summary: '需要核实发生时间',
        missingItems: ['发生时间', '已尝试步骤'],
        citations: ['citation-123'],
      }),
      model: 'test',
    })
    const wrapper = mount(RunSnapshot, { props: { snapshot } })
    expect(wrapper.find('dl').text()).toContain('需要补充信息')
    expect(wrapper.findAll('li').map((x) => x.text())).toEqual([
      '发生时间',
      '已尝试步骤',
      'citation-123',
    ])
    expect(wrapper.find('details').attributes('open')).toBeUndefined()
    expect(wrapper.find('pre').text()).toContain('test')
  })
  it('renders malformed text safely without interpreting HTML', () => {
    const wrapper = mount(RunSnapshot, { props: { snapshot: '<img src=x onerror=alert(1)>' } })
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img')
  })
})
