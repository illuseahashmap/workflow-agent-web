export type AgentRecoveryAction =
  | 'RETRY_PROVIDER'
  | 'REPAIR_TOOL_CALL'
  | 'REPAIR_OUTPUT'
  | 'WAIT_FOR_REVIEW'
  | 'CONFIGURATION'
  | 'NONE'

export interface AgentErrorPresentation {
  code: string
  title: string
  description: string
  action: AgentRecoveryAction
  actionLabel: string
}

const catalog: Record<string, Omit<AgentErrorPresentation, 'code'>> = {
  AGENT_OUTPUT_NOT_JSON: {
    title: '模型输出不是合法 JSON',
    description: '系统已尝试按输出契约修复一次；如果仍失败，需要检查输出字段配置或人工处理。',
    action: 'REPAIR_OUTPUT',
    actionLabel: '已执行一次输出修复',
  },
  AGENT_OUTPUT_SCHEMA_INVALID: {
    title: '模型输出不符合输出契约',
    description: '模型返回了 JSON，但字段、类型或必填项不符合当前 Agent 版本的 Schema。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '需要检查输出字段配置',
  },
  AGENT_INPUT_NOT_JSON: {
    title: '输入数据不是合法 JSON',
    description: '当前 Agent 配置了输入契约，请检查流程变量映射和输入字段类型。',
    action: 'CONFIGURATION',
    actionLabel: '需要修正输入配置',
  },
  AGENT_INPUT_SCHEMA_INVALID: {
    title: '输入数据不符合输入契约',
    description: '流程传入的数据缺少必填字段，或字段类型与 Agent 输入 Schema 不一致。',
    action: 'CONFIGURATION',
    actionLabel: '需要修正输入映射',
  },
  AGENT_TOOL_CALL_INVALID: {
    title: '工具调用格式无效',
    description: '模型没有生成可执行的工具调用。系统会限制修复次数，避免无限重试。',
    action: 'REPAIR_TOOL_CALL',
    actionLabel: '已执行一次工具调用修复',
  },
  AGENT_RESULT_EMPTY: {
    title: 'Agent 没有产生结果',
    description: '模型调用完成，但没有返回可用内容。请检查提示词、模型配置和结果策略。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '需要检查结果策略',
  },
  PROVIDER_UNAVAILABLE: {
    title: '模型 Provider 暂时不可用',
    description: '这是基础设施类临时故障，系统会按照重试预算和退避策略处理。',
    action: 'RETRY_PROVIDER',
    actionLabel: '可按策略重试',
  },
  PROVIDER_TIMEOUT: {
    title: '模型 Provider 请求超时',
    description: '请求超过了当前 Agent 版本的超时时间，系统不会无限重复调用。',
    action: 'RETRY_PROVIDER',
    actionLabel: '可按策略重试',
  },
  AGENT_CONFIGURATION_ERROR: {
    title: 'Agent 配置不可用',
    description: '当前发布版本的 Provider、凭证或执行配置不完整，需要管理员检查配置。',
    action: 'CONFIGURATION',
    actionLabel: '需要管理员处理',
  },
  PROVIDER_INVALID_RESPONSE: {
    title: 'Provider 返回了不可识别的响应',
    description:
      '模型服务已响应，但响应格式不符合当前 Provider 适配器契约。请检查模型接口类型和返回格式。',
    action: 'CONFIGURATION',
    actionLabel: '修复 Provider 配置后重试',
  },
  PROVIDER_RESPONSE_TOO_LARGE: {
    title: 'Provider 响应超过限制',
    description:
      '模型响应超过平台安全大小限制，系统不会直接放大限制。请调整模型输出或 Provider 配置。',
    action: 'CONFIGURATION',
    actionLabel: '修复输出配置后重试',
  },
  AGENT_RESULT_EVIDENCE_INSUFFICIENT: {
    title: 'Agent 结果证据不足',
    description: '结果虽然返回成功，但没有满足业务结果策略要求，系统不会绕过校验推进流程。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '检查结果策略后重试',
  },
  AGENT_RESULT_STATUS_INVALID: {
    title: '模型输出协议异常',
    description:
      '响应包含重复 JSON 字段或非法结果状态，不代表业务拒绝。请查看失败诊断；已转人工的实例应从人工任务处理。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '核对诊断并处理人工任务',
  },
  GRAPH_DELEGATION_RESULT_CONFLICT: {
    title: '主子任务结果不一致',
    description: '主任务与成功专家的指定输出字段没有通过一致性校验。请对照双方输出和版本契约。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '核对结果字段',
  },
  GRAPH_DELEGATION_EXHAUSTED: {
    title: '委派次数已用完',
    description: '本轮委派未取得可用的专家意见。请逐次检查专家适用范围、超时和失败记录。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '查看子任务记录',
  },
  AGENT_DELEGATION_OUTCOME_BLOCKED: {
    title: '专家结果需要核查',
    description: '专家给出了业务否决，或调用结果尚未确认。系统已阻止自动改派，请先核对原始回执。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '人工核查委派结果',
  },
  AGENT_DELEGATION_BUDGET_EXHAUSTED: {
    title: '委派预算不足',
    description: '剩余委派次数或执行时间不足，请检查主任务时限、收尾预留和子任务预算。',
    action: 'CONFIGURATION',
    actionLabel: '核对委派预算',
  },
  GRAPH_FAMILY_TOKEN_LIMIT: {
    title: '整组 Token 额度不足',
    description: '剩余 Token 不够预占下一次调用或主任务收尾。请检查整组消耗和仍在预占的调用。',
    action: 'CONFIGURATION',
    actionLabel: '核对整组 Token 上限',
  },
  GRAPH_FAMILY_COST_LIMIT: {
    title: '整组模型费用额度不足',
    description: '按锁定的费率计算，剩余费用额度不足以覆盖本次调用与必要的收尾预留。',
    action: 'CONFIGURATION',
    actionLabel: '核对整组费用上限',
  },
  GRAPH_FAMILY_PRICE_INVALID: {
    title: '整组计费条件不可用',
    description: '请管理员核对受信网关、模型、账户绑定和锁定的费率版本。平台已阻止后续模型调用。',
    action: 'CONFIGURATION',
    actionLabel: '核对计费配置',
  },
  GRAPH_FAMILY_USAGE_CONFLICT: {
    title: '整组模型用量需核查',
    description: '计量记录冲突或用量超出约定范围。请管理员核对原始计量凭据及外呼对账记录。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '人工复核用量',
  },
  GRAPH_DELEGATION_REVOKED: {
    title: '委派授权已撤销',
    description: '当前授权不再允许继续执行。请核查主子任务版本、工具授权和请求人权限。',
    action: 'CONFIGURATION',
    actionLabel: '核对委派授权',
  },
  AGENT_DEADLINE_EXCEEDED: {
    title: '任务超过截止时间',
    description: '本次任务的整体执行期限已到。请结合排队、等待、暂停和实际调用记录定位耗时。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '核对截止时间和执行记录',
  },
  AGENT_EXECUTION_ERROR: {
    title: 'Agent 执行异常',
    description: '执行过程中出现未分类异常。请保留运行编号和 Trace ID，交由管理员排查。',
    action: 'WAIT_FOR_REVIEW',
    actionLabel: '需要管理员排查',
  },
}

export function getAgentErrorPresentation(code?: string | null): AgentErrorPresentation | null {
  if (!code) return null
  return {
    code,
    ...(catalog[code] || {
      title: 'Agent 执行未完成',
      description: '系统已记录本次失败，但暂时没有匹配到更具体的恢复策略。请联系管理员。',
      action: 'WAIT_FOR_REVIEW',
      actionLabel: '需要管理员处理',
    }),
  }
}
