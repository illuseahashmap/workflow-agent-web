import type { AgentDelegation, AgentToolPolicy, AgentVersion, ToolDecisionGuard } from './types'
import type { SchemaField } from './composables/useAgentSchemaEditor'

type ToolGroup = { value: string; tools: string[] }

export interface PolicyForm {
  enabled: boolean
  existing: boolean
  legacy: boolean
  error?: string
  first: string
  required: string[]
  common: string[]
  selector: string
  groups: ToolGroup[]
  guards: ToolDecisionGuard[]
  delegation?: AgentDelegation
  removedDelegation?: AgentDelegation
}

const isObject = (item: unknown): item is Record<string, unknown> =>
  !!item && typeof item === 'object' && !Array.isArray(item)
const strings = (item: unknown): item is string[] =>
  Array.isArray(item) && item.every((value) => typeof value === 'string')

export const DELEGATE_AGENT = 'delegate_agent'

function supportedDelegation(item: unknown): item is AgentDelegation {
  return (
    isObject(item) &&
    Object.keys(item).length === ('result_fields' in item ? 5 : 4) &&
    (!('result_fields' in item) || strings(item.result_fields)) &&
    typeof item.max_children === 'number' &&
    typeof item.timeout_seconds === 'number' &&
    typeof item.reserve_seconds === 'number' &&
    Array.isArray(item.experts) &&
    item.experts.every(
      (entry) =>
        isObject(entry) &&
        Object.keys(entry).length === 3 &&
        typeof entry.alias === 'string' &&
        typeof entry.version_id === 'number' &&
        Number.isSafeInteger(entry.version_id) &&
        typeof entry.description === 'string',
    )
  )
}

// Called only on an explicit user change to the version tool set. Do not mutate loaded policies.
export function selectDelegation(form: PolicyForm, selected: boolean) {
  if (form.error || form.legacy || selected === Boolean(form.delegation)) return
  if (selected) {
    form.enabled = true
    form.delegation = form.removedDelegation ?? {
      max_children: 1,
      timeout_seconds: 60,
      reserve_seconds: 10,
      experts: [{ alias: '', version_id: 0, description: '' }],
    }
    if (!form.common.includes(DELEGATE_AGENT)) form.common.push(DELEGATE_AGENT)
    if (!form.required.includes(DELEGATE_AGENT)) form.required.push(DELEGATE_AGENT)
  } else {
    form.removedDelegation = form.delegation
    form.delegation = undefined
    form.common = form.common.filter((code) => code !== DELEGATE_AGENT)
    form.required = form.required.filter((code) => code !== DELEGATE_AGENT)
    if (form.first === DELEGATE_AGENT) form.first = ''
    if (!form.common.length && !form.groups.length && !form.guards.length) form.enabled = false
  }
}

function supported(policy: unknown): policy is AgentToolPolicy {
  if (!isObject(policy) || (policy.version !== 1 && policy.version !== 2)) return false
  const keys = ['version', 'required_first', 'common_tools', 'selector', 'groups', 'missing_guards']
  if (policy.version === 2) keys.push('required_tools', 'delegation')
  return (
    Object.keys(policy).every((key) => keys.includes(key)) &&
    (!('delegation' in policy) || supportedDelegation(policy.delegation)) &&
    typeof policy.required_first === 'string' &&
    (policy.version === 1 || strings(policy.required_tools)) &&
    strings(policy.common_tools) &&
    typeof policy.selector === 'string' &&
    isObject(policy.groups) &&
    Object.values(policy.groups).every(strings) &&
    Array.isArray(policy.missing_guards) &&
    policy.missing_guards.every(
      (guard) =>
        isObject(guard) &&
        Object.keys(guard).length === 3 &&
        strings(guard.pointers) &&
        strings(guard.unknown_values) &&
        strings(guard.allow_only),
    )
  )
}

export function loadToolPolicy(
  version: Pick<AgentVersion, 'outputSchema' | 'toolPolicy'> = {},
): PolicyForm {
  const blank: PolicyForm = {
    enabled: false,
    existing: false,
    legacy: false,
    first: '',
    required: [],
    common: [],
    selector: '',
    groups: [],
    guards: [],
  }
  let policy: unknown = version.toolPolicy
  if (policy == null && version.outputSchema?.trim()) {
    try {
      policy = JSON.parse(version.outputSchema)?.['x-graph-tool-policy']
    } catch {
      return { ...blank, error: '输出契约无法解析，请先通过接口修复。' }
    }
  }
  if (policy === undefined || policy === null) return blank
  if (!supported(policy)) {
    return { ...blank, error: '当前页面无法识别此工具策略，已阻止覆盖。请使用兼容版本编辑。' }
  }
  return {
    enabled: true,
    existing: true,
    delegation: policy.delegation && {
      ...policy.delegation,
      experts: policy.delegation.experts.map((expert) => ({ ...expert })),
      ...(policy.delegation.result_fields && {
        result_fields: [...policy.delegation.result_fields],
      }),
    },
    legacy: policy.version === 1,
    first: policy.required_first,
    required: policy.version === 1 ? [policy.required_first] : [...policy.required_tools!],
    common: [...policy.common_tools],
    selector: policy.selector,
    groups: Object.entries(policy.groups).map(([value, tools]) => ({ value, tools: [...tools] })),
    guards: policy.missing_guards.map((guard) => ({
      pointers: [...guard.pointers],
      unknown_values: [...guard.unknown_values],
      allow_only: [...guard.allow_only],
    })),
  }
}

export function upgradeToolPolicy(form: PolicyForm) {
  if (!form.legacy) return
  form.legacy = false
  if (!form.common.includes(form.first)) form.common.unshift(form.first)
  form.groups = form.groups
    .map(({ value, tools }) => ({
      value,
      tools: tools.filter((name) => name !== form.first),
    }))
    .filter((group) => group.tools.length)
  if (!form.groups.length) form.selector = ''
}

export function selectableFields(fields: SchemaField[]) {
  return fields
    .filter((field) => field.type === 'string' && field.path.trim())
    .map((field) => {
      const parts = field.path.split('.').map((part) => part.trim())
      return { label: parts.join('.'), value: '/' + parts.join('/') }
    })
    .filter(
      ({ value, label }) => value.length <= 256 && !/[~/]/.test(label) && !value.includes('//'),
    )
}

export type DelegationField = { value: string; label: string; type: string }
const fieldName = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const scalarTypes = ['string', 'number', 'boolean', 'integer']

// The editable representation defaults unknown types to string. Use the serialized
// contract here so a union or untyped property never becomes a match by accident.
export function delegationFields(schema?: string): DelegationField[] {
  if (!schema?.trim()) return []
  try {
    const root: unknown = JSON.parse(schema)
    if (
      !isObject(root) ||
      root.type !== 'object' ||
      !strings(root.required) ||
      !isObject(root.properties)
    )
      return []
    const required = new Set(root.required)
    return Object.entries(root.properties).flatMap(([name, node]) => {
      if (
        !required.has(name) ||
        !fieldName.test(name) ||
        !isObject(node) ||
        typeof node.type !== 'string' ||
        !scalarTypes.includes(node.type)
      )
        return []
      return [{ value: name, label: name + ' · ' + node.type, type: node.type }]
    })
  } catch {
    return []
  }
}

export function fieldMismatches(
  selected: string[] | undefined,
  parent: DelegationField[],
  childSchema?: string,
) {
  if (!selected?.length) return []
  const child = delegationFields(childSchema)
  return selected.filter(
    (name) =>
      !parent.some(
        (field) =>
          field.value === name &&
          child.some((candidate) => candidate.value === name && candidate.type === field.type),
      ),
  )
}

interface PolicyContext {
  resultFields?: DelegationField[]
  checklist: string[]
  verification: boolean
  delegationBlocked?: boolean
  parentTimeout?: number
}

export function policyContext(schema?: string): PolicyContext {
  const empty = { checklist: [], verification: false }
  if (!schema) return empty
  try {
    const root = JSON.parse(schema)
    if (!isObject(root)) return empty
    const checklist = root['x-graph-checklist']
    const facts = isObject(checklist) ? checklist.required_facts : null
    return {
      resultFields: delegationFields(schema),
      verification: 'x-graph-verification' in root,
      delegationBlocked: 'x-graph-planning' in root || 'x-graph-checklist' in root,
      checklist: Array.isArray(facts)
        ? [
            ...new Set(
              facts.flatMap((fact) =>
                isObject(fact) && typeof fact.tool === 'string' ? [fact.tool] : [],
              ),
            ),
          ]
        : [],
    }
  } catch {
    // loadToolPolicy handles invalid schemas and prevents saving.
    return empty
  }
}

function validLabel(value: string) {
  return !!value.trim() && value.trim() === value && value.length <= 128
}

function delegationIssue(form: PolicyForm, tools: string[], context: PolicyContext) {
  const delegation = form.delegation
  if (!tools.includes(DELEGATE_AGENT) && !delegation) return ''
  if (!tools.includes(DELEGATE_AGENT) || !delegation || !form.enabled || form.legacy)
    return '子 Agent 委派需要启用新版工具策略，并在工具集中选择「委派子 Agent」。'
  if (context.delegationBlocked || context.checklist.length)
    return '子 Agent 委派暂不支持事实清单或预规划。'
  if (!form.common.includes(DELEGATE_AGENT) || !form.required.includes(DELEGATE_AGENT))
    return '请将「委派子 Agent」同时加入公共工具和必需回执。'
  const selected = delegation.result_fields
  if (selected !== undefined) {
    if (
      !selected.length ||
      selected.length > 16 ||
      selected.length !== new Set(selected).size ||
      selected.some((name) => !fieldName.test(name))
    )
      return '请选取 1 至 16 个不重复的结果字段，或清空选择关闭核对。'
    if (selected.some((name) => !context.resultFields?.some((field) => field.value === name)))
      return '核对字段已不在主任务的必填输出中，或字段类型不支持。请重新选择。'
  }
  if (![1, 2].includes(delegation.max_children)) return '每次主任务最多可串行委派 1 或 2 次。'
  if (
    [delegation.timeout_seconds, delegation.reserve_seconds].some(
      (seconds) => !Number.isInteger(seconds) || seconds < 1 || seconds > 3600,
    )
  )
    return '子任务超时和主任务预留时间必须为 1 至 3600 秒的整数。'
  if (
    context.parentTimeout !== undefined &&
    delegation.reserve_seconds + 1 >= context.parentTimeout
  )
    return '主任务超时必须比预留时间至少多 2 秒。'
  if (delegation.experts.length < delegation.max_children || delegation.experts.length > 8)
    return '请至少配置与委派次数相同的不同专家，最多 8 位。'
  const aliases = new Set<string>()
  const versions = new Set<number>()
  for (const expert of delegation.experts) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(expert.alias) || aliases.has(expert.alias))
      return '专家别名需唯一，以小写字母开头，仅限小写字母、数字和下划线，最多 40 个字符。'
    if (
      !Number.isSafeInteger(expert.version_id) ||
      expert.version_id < 1 ||
      versions.has(expert.version_id)
    )
      return '请为每位专家选择不同的已发布 Agent 版本。'
    if (
      !expert.description.trim() ||
      expert.description.length > 256 ||
      [...expert.description].some((char) => {
        const code = char.charCodeAt(0)
        return code < 32 || (code >= 127 && code <= 159)
      })
    )
      return '请填写专家职责，最多 256 个字符，不能包含换行或控制字符。'
    aliases.add(expert.alias)
    versions.add(expert.version_id)
  }
  return ''
}

export function policyIssue(
  form: PolicyForm,
  tools: string[],
  fields: string[],
  decisions: string[],
  context: PolicyContext = { checklist: [], verification: false },
) {
  if (form.error) return form.error
  const delegationError = delegationIssue(form, tools, context)
  if (delegationError) return delegationError
  const { checklist, verification } = context
  if (!form.enabled) return ''
  const names = [...form.common, ...form.required, ...form.groups.flatMap((group) => group.tools)]
  if (form.first) names.push(form.first)
  if (names.some((code) => !tools.includes(code))) return '策略引用了工具集之外的工具，请重新选择。'
  if (!form.legacy) {
    if (checklist.length && form.groups.length)
      return '已有事实清单时不能配置业务工具组，请移除分组。'
    if (checklist.some((name) => !form.common.includes(name)))
      return '请把事实清单使用的所有工具加入公共工具。'
    if (checklist.length && form.required.some((name) => !checklist.includes(name)))
      return '已有事实清单时，必需回执只能来自清单中的工具。'
    if (
      verification &&
      !form.required.includes('knowledge_search') &&
      !checklist.includes('knowledge_search')
    )
      return checklist.length
        ? '启用证据核验时，请将知识检索（knowledge_search）加入事实清单。'
        : '启用证据核验时，请将知识检索（knowledge_search）加入公共工具和必需回执。'
    if (!form.common.length && !form.groups.length)
      return '请至少选择一个公共工具，或添加一个业务工具组。'
    if (form.required.some((code) => !form.common.includes(code)))
      return '必需回执只能来自公共工具。'
    if (form.first && !form.required.includes(form.first)) return '前置工具必须包含在必需回执中。'
  }
  if (form.common.length > 8) return '每次最多开放 8 个业务工具。'
  if (form.groups.length && !fields.includes(form.selector))
    return '请从输入字段中选择文本类型的业务分类字段。'
  if (form.groups.length > 64) return '最多配置 64 个业务工具组。'
  const seen = new Set<string>()
  for (const group of form.groups) {
    if (!validLabel(group.value) || seen.has(group.value))
      return '业务分类值不能为空、重复或含首尾空格。'
    seen.add(group.value)
    if (!group.tools.length) return '每个业务组至少需要一个专属工具。'
    if (group.tools.some((code) => form.common.includes(code)))
      return '同一个工具不能既是公共工具又是组内专属工具。'
    if (group.tools.length + form.common.length > 8)
      return '公共工具和单个业务组的工具合计不能超过 8 个。'
  }
  if (form.guards.length > 16) return '最多配置 16 条缺项约束。'
  let shared = decisions
  for (const guard of form.guards) {
    if (
      !guard.pointers.length ||
      guard.pointers.length > 32 ||
      guard.pointers.some((path) => !fields.includes(path))
    ) {
      return '每条约束请选 1 至 32 个文本类型的输入字段。'
    }
    if (guard.unknown_values.length > 16 || !guard.unknown_values.every(validLabel)) {
      return '每条约束最多配置 16 个缺项标记，每个标记为 1 至 128 个字符且首尾无空格。'
    }
    if (!decisions.length || !decisions.every(validLabel))
      return '请在输出字段中配置文本类型的 decision 和有效的可选值。'
    if (
      !guard.allow_only.length ||
      guard.allow_only.length > 32 ||
      guard.allow_only.some((item) => !decisions.includes(item))
    ) {
      return '请从 decision 已声明的可选值中选择 1 至 32 个允许的决策。'
    }
    shared = shared.filter((item) => guard.allow_only.includes(item))
  }
  if (form.guards.length && !shared.length)
    return '多条约束同时生效时，必须保留至少一个共同允许的决策。'
  return ''
}

export function policyPayload(form: PolicyForm) {
  if (form.error) throw new Error(form.error)
  if (!form.enabled) return form.existing ? { toolPolicy: null, clearToolPolicy: true } : {}
  const toolPolicy: AgentToolPolicy = {
    version: form.legacy ? 1 : 2,
    required_first: form.first || '',
    ...(form.legacy ? {} : { required_tools: form.required }),
    common_tools: form.common,
    selector: form.groups.length ? form.selector : '',
    groups: Object.fromEntries(form.groups.map((group) => [group.value, group.tools])),
    missing_guards: form.guards,
    ...(form.delegation ? { delegation: form.delegation } : {}),
  }
  return { toolPolicy }
}
