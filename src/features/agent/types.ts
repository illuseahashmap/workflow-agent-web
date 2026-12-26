export type AgentProviderType = 'MOCK' | 'OPENAI_COMPATIBLE'
export type AgentVersionStatus = 'DRAFT' | 'PUBLISHED'
export type AgentExecutionMode = 'MODEL_ONLY' | 'PLATFORM_AGENT' | 'REMOTE_AGENT'
export type AgentFailurePolicy = 'FAIL_PROCESS' | 'CONTINUE_EMPTY' | 'MANUAL_REVIEW'
export type AgentRunStatus =
  'QUEUED' | 'RUNNING' | 'PAUSED' | 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT' | 'CANCELLED'
export type AgentResultStatus = 'SUCCESS' | 'EMPTY' | 'PARTIAL' | 'REJECTED' | 'FAILED'

export interface AgentDefinition {
  id: number
  code: string
  name: string
  description?: string
  enabled: boolean
  latestVersion?: number
  publishedVersion?: number
  createdAt?: string
  updatedAt?: string
}

export interface AgentDefinitionCommand {
  code: string
  name: string
  description?: string
  enabled: boolean
}

export interface ToolDecisionGuard {
  pointers: string[]
  unknown_values: string[]
  allow_only: string[]
}

export interface DelegationExpert {
  alias: string
  version_id: number
  description: string
}

export interface AgentDelegation {
  result_fields?: string[]
  max_children: number
  timeout_seconds: number
  reserve_seconds: number
  experts: DelegationExpert[]
}

export interface AgentToolPolicy {
  delegation?: AgentDelegation
  version: 1 | 2
  required_first: string
  required_tools?: string[]
  common_tools: string[]
  selector: string
  groups: Record<string, string[]>
  missing_guards: ToolDecisionGuard[]
}

export interface AgentVersion {
  id: number
  definitionId: number
  version: number
  status: AgentVersionStatus
  executionMode?: AgentExecutionMode
  providerId?: number
  providerName?: string
  modelName?: string
  systemPrompt: string
  timeoutSeconds: number
  failurePolicy: AgentFailurePolicy
  inputSchema?: string
  outputSchema?: string
  toolPolicy?: AgentToolPolicy | null
  createdBy?: string
  publishedBy?: string
  publishedAt?: string
  createdAt?: string
  updatedAt?: string
  toolCodes?: string[]
  retrievalProfileVersionId?: number
}

export interface PublishedAgentVersion {
  id: number
  definitionId: number
  agentCode: string
  agentName: string
  version: number
  executionMode: AgentExecutionMode
  timeoutSeconds: number
  inputSchema?: string
  outputSchema?: string
  contractFingerprint: string
  toolCodes?: string[]
  retrievalProfileVersionId?: number
}

export interface AgentVersionCommand {
  executionMode: AgentExecutionMode
  providerId?: number
  modelName?: string
  systemPrompt: string
  timeoutSeconds: number
  failurePolicy: AgentFailurePolicy
  inputSchema?: string
  outputSchema?: string
  toolPolicy?: AgentToolPolicy | null
  clearToolPolicy?: boolean
  toolCodes?: string[]
  retrievalProfileVersionId?: number
}

export interface AgentProvider {
  id: number
  code: string
  name: string
  type: AgentProviderType
  baseUrl?: string
  defaultModel?: string
  enabled: boolean
  credentialConfigured: boolean
  credentialHint?: string
  createdAt?: string
  updatedAt?: string
}

export interface AgentProviderCommand {
  code: string
  name: string
  type: AgentProviderType
  baseUrl?: string
  defaultModel?: string
  credential?: string
  enabled: boolean
}

export type FamilyBudget =
  { enabled: false } | { enabled: true; maxTokens: number; maxCostMicros: number }

export interface FamilyBudgetLedger {
  rootRunId: string
  currency: 'CNY'
  priceVersion: string
  maxTokens: number
  maxCostMicros: number
  usedTokens: number
  usedCostMicros: number
  heldTokens: number
  heldCostMicros: number
  remainingTokens: number
  remainingCostMicros: number
  pendingCalls: number
  blocked: boolean
}

export interface AgentRuntimeBinding {
  familyBudget?: FamilyBudget
  backend: 'NATIVE' | 'LANGGRAPH'
  artifactDigest: string | null
  stateSchemaVersion: 2
  maxModelCalls: number
  maxToolCalls: number
}

export type DelegationOutcome =
  | 'WAITING_HANDOFF'
  | 'IN_PROGRESS'
  | 'NOT_APPLICABLE'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'TIMED_OUT'
  | 'CANCELLED'
  | 'UNVERIFIED'

export interface AgentRun {
  executionBackend?: 'NATIVE' | 'LANGGRAPH' | null
  delegationOutcome?: DelegationOutcome | null
  delegationReceived?: boolean | null
  triggerType?: string
  parentRunId?: number | null
  delegationExpert?: string | null
  id: number
  agentCode: string
  agentName: string
  agentVersion: number
  status: AgentRunStatus
  resultStatus?: AgentResultStatus
  processInstanceId?: string
  activityId?: string
  errorCode?: string
  traceId?: string
  deadlineAt: string
  startedAt?: string
  completedAt?: string
  createdAt: string
  updatedAt: string
}

export interface AgentRuntimeOverview {
  queued: number
  running: number
  pauseRequested: number
  paused: number
  retryWaiting: number
  reviewRequired: number
  expiredLeases: number
  succeededLast24Hours: number
  failedLast24Hours: number
  timedOutLast24Hours: number
  cancelledLast24Hours: number
  oldestQueuedAt?: string
  generatedAt: string
}

export interface AgentRunAttempt {
  id: number
  attemptNo: number
  status: AgentRunStatus
  errorCode?: string
  startedAt?: string
  completedAt?: string
  createdAt: string
  updatedAt: string
}

export interface AgentRunStep {
  id: number
  attemptId: number
  sequenceNo: number
  stepType: string
  status: 'PENDING' | 'RUNNING' | 'PAUSED' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED'
  errorCode?: string
  startedAt?: string
  completedAt?: string
  createdAt: string
  updatedAt: string
}

export interface AgentRunCheckpoint {
  id: number
  attemptId: number
  sequenceNo: number
  checkpointType: string
  snapshotJson: string
  createdAt: string
}

export interface AgentRunStateHistory {
  id: number
  attemptId?: number
  oldStatus: AgentRunStatus
  newStatus: AgentRunStatus
  reasonCode: string
  operatorType: 'SYSTEM' | 'WORKER' | 'USER'
  operatorId: string
  traceId: string
  createdAt: string
}

export type AgentFailureCategory =
  | 'PROVIDER_TRANSIENT'
  | 'PROVIDER_PERMANENT'
  | 'OUTPUT_CONTRACT'
  | 'TOOL_PROTOCOL'
  | 'INPUT_CONTRACT'
  | 'CONFIGURATION'
  | 'RESULT_POLICY'
  | 'BUSINESS_REJECTION'
  | 'EXECUTION_UNEXPECTED'
  | 'DEADLINE'

export type AgentRecoveryAction =
  | 'RETRY_PROVIDER'
  | 'REPAIR_OUTPUT'
  | 'REPAIR_TOOL_CALL'
  | 'WAIT_FOR_REVIEW'
  | 'FIX_CONFIGURATION'
  | 'REJECT_BUSINESS'
  | 'TERMINATE'

export interface AgentRecoveryDecision {
  id: number
  attemptId: number
  stepId: number
  errorCode: string
  failureCategory: AgentFailureCategory
  action: AgentRecoveryAction
  retryScheduled: boolean
  requiresHumanReview: boolean
  resultStatus?: AgentResultStatus
  reason: string
  createdAt: string
}

export interface AgentModelInvocation {
  id: number
  attemptId: number
  stepId: number
  providerName: string
  requestedModel: string
  actualModel?: string
  providerRequestId?: string
  finishReason?: string
  status: 'SUCCEEDED' | 'FAILED'
  inputTokens: number
  outputTokens: number
  reasoningTokens: number
  latencyMillis?: number
  errorCode?: string
  createdAt: string
  completedAt?: string
}

export interface AgentRunPayload {
  inputSnapshotJson?: string
  outputSnapshotJson?: string
}

export interface AgentManualRunCommand {
  definitionId: number
  input: string
}

export interface AgentRunSubmission {
  runId: number
  status: AgentRunStatus
}

export interface GraphCheckpoint {
  checkpointId: string
  parentCheckpointId: string | null
  createdAt: string | null
  step: number | null
  source: string | null
  status: string | null
  stateJson: string
  truncated: boolean
  nodes: string[]
  nextNodes: string[]
  pendingTasks: Array<{ taskId: string; channel: string }>
}

export interface GraphCheckpointPage {
  availability: 'AVAILABLE' | 'UNAVAILABLE' | 'NOT_CONFIGURED' | 'NOT_APPLICABLE'
  items: GraphCheckpoint[]
  nextCursor: string | null
}

export interface GraphRunTrace {
  familyBudget?: FamilyBudgetLedger | null
  source: string
  models: Array<Record<string, string | number | boolean | null>>
  steps: Array<Record<string, string | number | boolean | null>>
  checkpointSummaries: Array<Record<string, string | number | boolean | null>>
  recovery: Array<Record<string, string | number | boolean | null>>
}

export interface AgentRunDetail {
  children?: AgentRun[]
  graphTrace?: GraphRunTrace | null
  run: AgentRun
  payload: AgentRunPayload
  attempts: AgentRunAttempt[]
  steps: AgentRunStep[]
  modelInvocations: AgentModelInvocation[]
  checkpoints: AgentRunCheckpoint[]
  stateHistory: AgentRunStateHistory[]
  recoveryDecisions: AgentRecoveryDecision[]
}
