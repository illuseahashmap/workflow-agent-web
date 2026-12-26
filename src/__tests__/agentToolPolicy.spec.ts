import { describe, expect, it } from 'vitest'
import { useAgentSchemaEditor } from '@/features/agent/composables/useAgentSchemaEditor'
import {
  policyContext,
  loadToolPolicy,
  policyIssue,
  policyPayload,
  selectableFields,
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
