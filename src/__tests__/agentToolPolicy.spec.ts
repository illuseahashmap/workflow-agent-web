import { describe, expect, it } from 'vitest'
import { useAgentSchemaEditor } from '@/features/agent/composables/useAgentSchemaEditor'
import {
  delegationFields,
  fieldMismatches,
  policyContext,
  loadToolPolicy,
  policyIssue,
  policyPayload,
  selectableFields,
  selectDelegation,
  upgradeToolPolicy,
} from '@/features/agent/toolPolicy'

const v1 = {
  version: 1 as const,
  required_first: 'lookup',
  common_tools: ['info'],
  selector: '/ticket/kind',
  groups: { repair: ['warranty'] },
  missing_guards: [],
}
const v2 = { ...v1, version: 2 as const, required_first: '', required_tools: ['info'] }
const advanced = {
  type: 'object',
  additionalProperties: false,
  required: ['ticket'],
  properties: {
    ticket: {
      type: 'object',
      required: ['kind'],
      additionalProperties: false,
      properties: {
        kind: { type: 'string', enum: ['repair', 'installation'], maxLength: 10 },
        code: { type: 'number' },
      },
    },
    details: {
      type: 'array',
      minItems: 1,
      uniqueItems: true,
      items: { type: 'object', properties: { name: { type: 'string', minLength: 1 } } },
    },
    decision: { type: 'string', enum: ['READY', 'REVIEW'] },
  },
  allOf: [
    { if: { properties: { decision: { const: 'READY' } } }, else: { required: ['details'] } },
  ],
  'x-graph-verification': { version: 1 },
  'x-graph-memory': { version: 2 },
  'x-graph-routing': { version: 1 },
  'x-graph-checklist': { required_facts: [{ tool: 'info' }] },
}
const schema = JSON.stringify(advanced, null, 2)
const fields = ['/ticket/kind']
const tools = ['lookup', 'info', 'warranty']

describe('agent editor preserves advanced contracts', () => {
  it('leaves original strings unchanged and detaches only the old policy key', () => {
    const editor = useAgentSchemaEditor()
    editor.reset(schema, schema)
    expect(editor.buildInputSchema()).toBe(schema)
    expect(editor.buildOutputSchema()).toBe(schema)
    editor.reset(schema, JSON.stringify({ ...advanced, 'x-graph-tool-policy': v1 }))
    expect(JSON.parse(editor.buildOutputSchema())).toEqual(advanced)
    expect(selectableFields(editor.inputSchemaFields.value).map((field) => field.value)).toEqual([
      '/ticket/kind',
      '/decision',
    ])
  })
  it('changes only edited fields and their required flags, retaining nested constraints', () => {
    const editor = useAgentSchemaEditor()
    editor.reset(schema, schema)
    const ticket = editor.inputSchemaFields.value.find((field) => field.path === 'ticket.kind')!
    ticket.description = '分类'
    ticket.required = false
    editor.addInputSchemaField()
    Object.assign(editor.inputSchemaFields.value.slice(-1)[0]!, {
      path: 'ticket.contact',
      required: true,
    })
    const expected = structuredClone(advanced)
    expected.properties.ticket.required = ['contact']
    Object.assign(expected.properties.ticket.properties.kind, { description: '分类' })
    Object.assign(expected.properties.ticket.properties, { contact: { type: 'string' } })
    expect(JSON.parse(editor.buildInputSchema())).toEqual(expected)
    const decision = editor.outputSchemaFields.value.find((field) => field.path === 'decision')!
    decision.choices!.push('WAIT')
    const updated = structuredClone(advanced)
    updated.properties.decision.enum.push('WAIT')
    expect(JSON.parse(editor.buildOutputSchema())).toEqual(updated)
  })
  it('rejects malformed and conflicting fields, never writes inherited object keys', () => {
    const editor = useAgentSchemaEditor()
    editor.reset('{', '')
    expect(() => editor.buildInputSchema()).toThrow('解析失败')
    editor.addOutputSchemaField()
    editor.outputSchemaFields.value[0]!.path = '__proto__.example'
    expect(
      JSON.parse(editor.buildOutputSchema()).properties.__proto__.properties.example.type,
    ).toBe('string')
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'example')).toBe(false)
    editor.addOutputSchemaField()
    editor.outputSchemaFields.value[1]!.path = '__proto__.example'
    expect(() => editor.buildOutputSchema()).toThrow('重复')
  })
})
describe('versioned tool policy', () => {
  it('keeps v1 unchanged, upgrades only with an explicit action and gives the separate policy priority', () => {
    const outputSchema = JSON.stringify({ 'x-graph-tool-policy': v1 })
    const legacy = loadToolPolicy({ outputSchema })
    expect(policyPayload(legacy)).toEqual({ toolPolicy: v1 })
    expect(policyIssue(legacy, tools, fields, [])).toBe('')
    upgradeToolPolicy(legacy)
    expect(policyPayload(legacy).toolPolicy).toEqual({
      ...v1,
      version: 2,
      required_tools: ['lookup'],
      common_tools: ['lookup', 'info'],
    })
    const independent = loadToolPolicy({ outputSchema, toolPolicy: v2 })
    expect(policyPayload(independent)).toEqual({ toolPolicy: v2 })
    independent.common.length = 0
    expect(v2.common_tools).toEqual(['info'])
    independent.enabled = false
    expect(policyPayload(independent)).toEqual({ toolPolicy: null, clearToolPolicy: true })
    expect(policyPayload(loadToolPolicy())).toEqual({})
  })
  it('allows required tools without a first action and detects unauthorized or inconsistent groups', () => {
    const form = loadToolPolicy({ toolPolicy: v2 })
    const issue = () => policyIssue(form, tools, fields, [])
    expect(issue()).toBe('')
    expect(policyIssue(form, ['info'], fields, [])).toContain('工具集')
    expect(policyIssue(form, tools, [], [])).toContain('分类字段')
    form.first = 'lookup'
    expect(issue()).toContain('前置工具')
    form.first = ''
    form.required = ['lookup']
    expect(issue()).toContain('必需回执')
    form.required = []
    form.groups.push({ value: 'repair', tools: ['lookup'] })
    expect(issue()).toContain('重复')
    form.groups.pop()
    form.common.push('warranty')
    expect(issue()).toContain('专属工具')
    form.common = Array.from({ length: 8 }, (_, i) => 'item' + i)
    expect(policyIssue(form, [...form.common, 'warranty'], fields, [])).toContain('8')
  })
  it('checks fact tools and requires a common allowed decision for concurrent guards', () => {
    const form = loadToolPolicy({ toolPolicy: v2 })
    const scope = { ...policyContext(schema), verification: false }
    const issue = () => policyIssue(form, tools, fields, ['ONE', 'TWO'], scope)
    expect(scope.checklist).toEqual(['info'])
    expect(issue()).toContain('不能配置业务工具组')
    form.groups = []
    expect(issue()).toBe('')
    form.common.push('lookup')
    expect(issue()).toBe('')
    form.common.pop()
    form.common.push('lookup')
    form.required.push('lookup')
    expect(issue()).toContain('清单')
    form.required.pop()
    form.guards.push({ pointers: fields, unknown_values: ['未知'], allow_only: ['ONE'] })
    expect(issue()).toBe('')
    form.guards.push({ pointers: fields, unknown_values: [], allow_only: ['TWO'] })
    expect(issue()).toContain('共同允许')
    form.guards[1]!.allow_only.push('ONE')
    expect(issue()).toBe('')
    expect(policyIssue(form, tools, fields, [])).toContain('decision')
  })
  it('requires knowledge search for verification via the checklist or mandatory tools', () => {
    const form = loadToolPolicy({ toolPolicy: v2 })
    form.groups = []
    form.common.push('knowledge_search')
    const scope = policyContext(schema)
    const issue = () => policyIssue(form, [...tools, 'knowledge_search'], fields, [], scope)
    expect(scope.verification).toBe(true)
    expect(issue()).toContain('加入事实清单')
    scope.checklist.push('knowledge_search')
    expect(issue()).toBe('')
    scope.checklist = []
    expect(issue()).toContain('加入公共工具和必需回执')
    form.required.push('knowledge_search')
    expect(issue()).toBe('')
  })
  it('never drops unknown future policy fields', () => {
    const form = loadToolPolicy({
      outputSchema: JSON.stringify({ 'x-graph-tool-policy': { ...v2, new_setting: true } }),
    })
    expect(() => policyPayload(form)).toThrow('阻止覆盖')
  })
})

describe('serial child delegation', () => {
  const selected = [...tools, 'delegate_agent']
  const delegation = {
    max_children: 1,
    timeout_seconds: 30,
    reserve_seconds: 8,
    experts: [{ alias: 'repair', version_id: 78, description: '判断维修范围' }],
  }
  const policy = {
    ...v2,
    common_tools: ['info', 'delegate_agent'],
    required_tools: ['info', 'delegate_agent'],
    delegation,
  }
  it('preserves the frozen policy across unrelated edits and only removes it on request', () => {
    const form = loadToolPolicy({ toolPolicy: policy })
    expect(policyIssue(form, selected, fields, [])).toBe('')
    expect(policyPayload(form)).toEqual({ toolPolicy: policy })
    form.delegation!.experts[0]!.alias = 'warranty'
    expect(policy.delegation.experts[0]!.alias).toBe('repair')
    selectDelegation(form, false)
    expect(policyPayload(form)).toEqual({ toolPolicy: v2 })
    selectDelegation(form, true)
    expect(policyPayload(form).toolPolicy?.delegation?.experts[0]?.alias).toBe('warranty')
    const futureExpert = { ...delegation.experts[0]!, future_option: true }
    const stale = loadToolPolicy({
      toolPolicy: {
        ...policy,
        delegation: {
          ...delegation,
          experts: [futureExpert],
        },
      },
    })
    expect(() => policyPayload(stale)).toThrow('阻止覆盖')
  })
  it('adds a mandatory common tool only on explicit selection and leaves legacy untouched', () => {
    const legacy = loadToolPolicy({ toolPolicy: v1 })
    selectDelegation(legacy, true)
    expect(policyPayload(legacy)).toEqual({ toolPolicy: v1 })
    const blank = loadToolPolicy()
    selectDelegation(blank, true)
    expect(blank.enabled).toBe(true)
    expect(blank.common).toEqual(['delegate_agent'])
    expect(blank.required).toEqual(['delegate_agent'])
    expect(policyIssue(blank, selected, fields, [])).toContain('别名')
    blank.delegation = delegation
    expect(policyIssue(blank, selected, fields, [])).toBe('')
    blank.required = []
    expect(policyIssue(blank, selected, fields, [])).toContain('必需回执')
    selectDelegation(blank, false)
    expect(policyPayload(blank)).toEqual({})
  })
  it('supports optional scalar matches, rejects schema drift and preserves the original policy', () => {
    const contract = JSON.stringify({
      type: 'object',
      required: [
        'decision',
        'price',
        'count',
        'isFree',
        'bad-name',
        'items',
        'root',
        'union',
        'missing',
      ],
      properties: {
        decision: { type: 'string' },
        price: { type: 'number' },
        count: { type: 'integer' },
        isFree: { type: 'boolean' },
        optional: { type: 'boolean' },
        'bad-name': { type: 'string' },
        items: { type: 'array' },
        root: { type: 'object', required: ['nested'], properties: { nested: { type: 'string' } } },
        union: { type: ['string', 'null'] },
        missing: { description: 'no type' },
      },
    })
    const candidates = delegationFields(contract)
    expect(candidates.map((field) => field.value)).toEqual(['decision', 'price', 'count', 'isFree'])
    const matching = {
      ...policy,
      delegation: { ...delegation, result_fields: ['decision', 'count'] },
    }
    const form = loadToolPolicy({ toolPolicy: matching })
    const issue = () => policyIssue(form, selected, fields, [], policyContext(contract))
    expect(issue()).toBe('')
    expect(policyPayload(form)).toEqual({ toolPolicy: matching })
    expect(fieldMismatches(form.delegation!.result_fields, candidates, contract)).toEqual([])
    expect(
      fieldMismatches(
        form.delegation!.result_fields,
        candidates,
        contract.replace('integer', 'number'),
      ),
    ).toEqual(['count'])
    expect(fieldMismatches(form.delegation!.result_fields, candidates, undefined)).toEqual([
      'decision',
      'count',
    ])
    form.delegation!.result_fields!.push('decision')
    expect(issue()).toContain('不重复')
    expect(matching.delegation.result_fields).toEqual(['decision', 'count'])
    form.delegation!.result_fields = ['optional']
    expect(issue()).toContain('必填')
    form.delegation!.result_fields = Array.from({ length: 17 }, (_, index) => 'k' + index)
    expect(issue()).toContain('16')
    delete form.delegation!.result_fields
    expect(policyPayload(form)).toEqual({ toolPolicy: policy })
  })
  it('checks reserve, fallback diversity, expert aliases, versions, role and conflicting modes', () => {
    const form = loadToolPolicy({ toolPolicy: policy })
    const issue = () => policyIssue(form, selected, fields, [])
    expect(
      policyIssue(form, selected, fields, [], { ...policyContext(), parentTimeout: 9 }),
    ).toContain('预留时间')
    expect(policyIssue(form, selected, fields, [], policyContext(schema))).toContain('预规划')
    form.delegation!.max_children = 2
    expect(issue()).toContain('委派次数')
    form.delegation!.experts.push({ ...delegation.experts[0]! })
    expect(issue()).toContain('别名')
    const second = form.delegation!.experts[1]!
    second.alias = 'warranty'
    expect(issue()).toContain('版本')
    second.version_id = 79
    second.description = '  '
    expect(issue()).toContain('职责')
    second.description = '核定保修期限'
    expect(issue()).toBe('')
    form.delegation!.timeout_seconds = 3601
    expect(issue()).toContain('3600')
  })
})
