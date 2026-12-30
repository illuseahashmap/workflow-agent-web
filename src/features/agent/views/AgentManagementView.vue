<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { ElMessage } from 'element-plus'
import { Bot, CirclePlay, Plus, RefreshCw, Search, ServerCog, ShieldCheck } from '@lucide/vue'
import { getErrorMessage } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import ListEmptyState from '@/components/ListEmptyState.vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import GraphRunTrace from '../components/GraphRunTrace.vue'
import RunFamily from '../components/RunFamily.vue'
import FamilyBudgetSummary from '../components/FamilyBudgetSummary.vue'
import RunSnapshot from '../components/RunSnapshot.vue'
import AgentProviderTable from '../components/AgentProviderTable.vue'
import AgentRuntimeBindingButton from '../components/AgentRuntimeBindingButton.vue'
import TableTagCell from '@/components/TableTagCell.vue'
import TablePagination from '@/components/TablePagination.vue'
import MetricCard from '@/components/MetricCard.vue'
import DirectoryPageShell from '@/components/DirectoryPageShell.vue'
import QueryPanel from '@/components/QueryPanel.vue'
import DataTablePanel from '@/components/DataTablePanel.vue'
import { reviewAccess, listReviews, summary as reviewSummary } from '@/features/operations/reviews'
import { APP_PERMISSION, APP_ROLE, hasAccess } from '@/features/auth/authorization'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, promptRequired } from '@/utils/confirmation'
import { formatDateTime, formatVersion } from '@/utils/format'
import { areQueryParamsEqual } from '@/utils/query'
import { getStatusLabel } from '@/utils/status'
import { agentApi, agentProviderApi, agentRunApi } from '../api'
import { toolApi, type PublishedMcpTool } from '@/features/tool'
import { useAgentSchemaEditor } from '../composables/useAgentSchemaEditor'
import SchemaFieldsEditor from '../components/SchemaFieldsEditor.vue'
import ToolPolicyEditor from '../components/ToolPolicyEditor.vue'
import {
  DELEGATE_AGENT,
  selectDelegation,
  policyContext,
  loadToolPolicy,
  policyIssue,
  policyPayload,
  selectableFields,
} from '../toolPolicy'
import { getAgentErrorPresentation } from '../errorPresentation'
import { graphRun, isChild, runRefreshInterval, terminalRecovery } from '../runDelegation'
import type {
  AgentDefinition,
  AgentDefinitionCommand,
  AgentFailurePolicy,
  AgentProvider,
  AgentProviderCommand,
  AgentProviderType,
  AgentRun,
  AgentRunStatus,
  AgentVersion,
  AgentVersionCommand,
} from '../types'

const authStore = useAuthStore()
const queryClient = useQueryClient()
const tenantCode = computed(() => authStore.user?.tenantCode || '')
const canManageAgents = computed(() =>
  hasAccess(authStore.user, {
    requiredAnyRoles: [APP_ROLE.platformAdministrator, APP_ROLE.tenantAdministrator],
    requiredAnyPermissions: [APP_PERMISSION.agentManage],
  }),
)
const canReadRuns = computed(() =>
  hasAccess(authStore.user, {
    requiredAnyRoles: [APP_ROLE.platformAdministrator, APP_ROLE.tenantAdministrator],
    requiredAnyPermissions: [APP_PERMISSION.agentRunRead],
  }),
)
const canExecuteRuns = computed(() =>
  hasAccess(authStore.user, {
    requiredAnyRoles: [APP_ROLE.platformAdministrator, APP_ROLE.tenantAdministrator],
    requiredAnyPermissions: [APP_PERMISSION.agentRunExecute],
  }),
)
const activeTab = ref(canManageAgents.value ? 'agents' : 'runs')
const agentRunStatuses: AgentRunStatus[] = [
  'QUEUED',
  'RUNNING',
  'PAUSED',
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
  'CANCELLED',
]

const agentQuery = reactive({
  keyword: '',
  enabled: undefined as boolean | undefined,
  pageNum: 1,
  pageSize: 20,
})
const appliedAgentQuery = ref({ ...agentQuery })
const providerQuery = reactive({
  keyword: '',
  enabled: undefined as boolean | undefined,
  pageNum: 1,
  pageSize: 20,
})
const appliedProviderQuery = ref({ ...providerQuery })
const runQuery = reactive({
  keyword: '',
  status: undefined as AgentRunStatus | undefined,
  pageNum: 1,
  pageSize: 20,
})
const appliedRunQuery = ref({ ...runQuery })

const agentsQuery = useQuery({
  queryKey: computed(() => queryKeys.agentPage(tenantCode.value, appliedAgentQuery.value)),
  queryFn: () => agentApi.page(appliedAgentQuery.value),
  enabled: computed(() => Boolean(tenantCode.value && canManageAgents.value)),
})
const providersQuery = useQuery({
  queryKey: computed(() =>
    queryKeys.agentProviderPage(tenantCode.value, appliedProviderQuery.value),
  ),
  queryFn: () => agentProviderApi.page(appliedProviderQuery.value),
  enabled: computed(() => Boolean(tenantCode.value && canManageAgents.value)),
})
const enabledProvidersQuery = useQuery({
  queryKey: computed(() => queryKeys.enabledAgentProviders(tenantCode.value)),
  queryFn: agentProviderApi.enabled,
  enabled: computed(() => Boolean(tenantCode.value && canManageAgents.value)),
})
const runsQuery = useQuery({
  queryKey: computed(() => queryKeys.agentRunPage(tenantCode.value, appliedRunQuery.value)),
  queryFn: () => agentRunApi.page(appliedRunQuery.value),
  enabled: computed(() => Boolean(tenantCode.value && canReadRuns.value)),
})
const runtimeOverviewQuery = useQuery({
  queryKey: computed(() => queryKeys.agentRuntimeOverview(tenantCode.value)),
  queryFn: agentRunApi.overview,
  enabled: computed(() => Boolean(tenantCode.value && canReadRuns.value)),
  refetchInterval: 15_000,
})
const selectedRunId = ref<number>()
const runDetailVisible = ref(false)
const runDetailQuery = useQuery({
  queryKey: computed(() => queryKeys.agentRunDetail(tenantCode.value, selectedRunId.value || 0)),
  queryFn: () => agentRunApi.detail(selectedRunId.value!),
  enabled: computed(() =>
    Boolean(tenantCode.value && selectedRunId.value && runDetailVisible.value),
  ),
  refetchInterval: (query) => runRefreshInterval(query.state.data),
})
const isChildRun = computed(() => isChild(runDetailQuery.data.value?.run))
const recovery = computed(() => terminalRecovery(runDetailQuery.data.value))
watch(
  () => runDetailQuery.data.value?.run.status,
  (status) => {
    if (status && ['SUCCEEDED', 'FAILED', 'TIMED_OUT', 'CANCELLED'].includes(status)) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.agentRuns(tenantCode.value) })
    }
  },
)

const manualRunDialogVisible = ref(false)
const manualRunAgent = ref<AgentDefinition>()
const manualRunInput = ref('')
const submitManualRunMutation = useMutation({
  mutationFn: () =>
    agentRunApi.submitManual({
      definitionId: manualRunAgent.value!.id,
      input: manualRunInput.value.trim(),
    }),
  onSuccess: async (submission) => {
    manualRunDialogVisible.value = false
    activeTab.value = 'runs'
    selectedRunId.value = submission.runId
    runDetailVisible.value = true
    ElMessage.success(`测试运行 #${submission.runId} 已进入执行队列`)
    await queryClient.invalidateQueries({ queryKey: queryKeys.agentRuns(tenantCode.value) })
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

const retryAgentRunMutation = useMutation({
  mutationFn: (reason: string) => agentRunApi.retry(selectedRunId.value!, reason),
  onSuccess: async () => {
    ElMessage.success('已重新排队，修复后的配置将在当前 Agent 节点重新执行')
    await refreshRunOperations()
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

const cancelAgentRunMutation = useMutation({
  mutationFn: (reason: string) => agentRunApi.cancel(selectedRunId.value!, reason),
  onSuccess: async () => {
    ElMessage.success('运行已取消，系统已记录处置原因')
    await refreshRunOperations()
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

async function refreshRunOperations() {
  await Promise.all([
    runDetailQuery.refetch(),
    runtimeOverviewQuery.refetch(),
    queryClient.invalidateQueries({ queryKey: queryKeys.agentRuns(tenantCode.value) }),
  ])
}

const pauseAgentRunMutation = useMutation({
  mutationFn: (reason: string) => agentRunApi.pause(selectedRunId.value!, reason),
  onSuccess: async () => {
    ElMessage.success('暂停请求已受理；运行中的任务会在下一个安全检查点暂停')
    await refreshRunOperations()
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

const resumeAgentRunMutation = useMutation({
  mutationFn: (reason: string) => agentRunApi.resume(selectedRunId.value!, reason),
  onSuccess: async () => {
    ElMessage.success('运行已从最近检查点重新排队')
    await refreshRunOperations()
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

async function pauseActiveRun() {
  const reason = await promptRequired(
    '运行中的任务会在下一个持久化安全边界暂停，不会强制中断模型或工具调用。',
    '暂停 Agent 运行',
    { inputPlaceholder: '请输入暂停原因', inputValidator: (value) => value.trim().length > 0 },
  )
  if (reason) pauseAgentRunMutation.mutate(reason)
}

async function resumePausedRun() {
  const reason = await promptRequired(
    runDetailQuery.data.value && graphRun(runDetailQuery.data.value)
      ? '恢复后会从检查点继续，原有截止时间与调用预算保持不变。'
      : '恢复后会创建新的 Attempt，并从最近的完整检查点继续。',
    '恢复 Agent 运行',
    { inputPlaceholder: '请输入恢复说明', inputValidator: (value) => value.trim().length > 0 },
  )
  if (reason) resumeAgentRunMutation.mutate(reason)
}

function findAgentForNewTest() {
  const detail = runDetailQuery.data.value
  if (!detail || recovery.value !== 'new-test') return
  runDetailVisible.value = false
  activeTab.value = 'agents'
  Object.assign(agentQuery, { keyword: detail.run.agentCode, enabled: undefined })
  searchAgents()
}

async function retryFailedRun() {
  if (recovery.value !== 'retry') return
  const reason = await promptRequired(
    '请说明已完成的修复，例如“已补充 Provider 凭证”或“已修正输出 Schema”。',
    '修复后重新执行',
    { inputPlaceholder: '请输入处置说明', inputValidator: (value) => value.trim().length > 0 },
  )
  if (reason) {
    retryAgentRunMutation.mutate(reason)
  }
}

async function cancelActiveRun() {
  const confirmed = await confirmAction(
    '取消后当前 Agent 不会继续调用模型或工具，是否继续？',
    '取消运行',
    { confirmButtonText: '确认取消', cancelButtonText: '返回', type: 'warning' },
  )
  if (!confirmed) return
  const reason = await promptRequired('请说明取消原因，便于后续审计和恢复分析。', '填写取消原因', {
    inputPlaceholder: '请输入处置说明',
    inputValidator: (value) => value.trim().length > 0,
  })
  if (reason) cancelAgentRunMutation.mutate(reason)
}

const agentDialogVisible = ref(false)
const editingAgentId = ref<number>()
const agentForm = reactive<AgentDefinitionCommand>({
  code: '',
  name: '',
  description: '',
  enabled: true,
})
const saveAgentMutation = useMutation({
  mutationFn: async () => {
    if (!agentForm.code.trim() || !agentForm.name.trim())
      throw new Error('Agent 编码和名称不能为空')
    const payload = {
      ...agentForm,
      code: agentForm.code.trim(),
      name: agentForm.name.trim(),
      description: agentForm.description?.trim(),
    }
    return editingAgentId.value
      ? agentApi.update(editingAgentId.value, payload)
      : agentApi.create(payload)
  },
  onSuccess: async () => {
    agentDialogVisible.value = false
    ElMessage.success(
      editingAgentId.value ? 'Agent 信息已更新' : `Agent 已创建，并生成草稿${formatVersion(1)}`,
    )
    await queryClient.invalidateQueries({ queryKey: queryKeys.agents(tenantCode.value) })
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

const deleteAgentMutation = useMutation({
  mutationFn: (agent: AgentDefinition) => agentApi.delete(agent.id),
  onSuccess: async () => {
    ElMessage.success('Agent 定义已删除')
    await queryClient.invalidateQueries({ queryKey: queryKeys.agents(tenantCode.value) })
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

async function deleteAgent(agent: AgentDefinition) {
  const confirmed = await confirmAction(
    `确认删除 Agent“${agent.name}”吗？仅未发布且没有运行记录的定义可以删除，此操作不可恢复。`,
    '删除 Agent 定义',
    { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' },
  )
  if (confirmed) deleteAgentMutation.mutate(agent)
}

const versionDialogVisible = ref(false)
const versionEditorVisible = ref(false)
const selectedAgent = ref<AgentDefinition>()
const editingVersion = ref<AgentVersion>()
const versionForm = reactive<AgentVersionCommand>({
  executionMode: 'MODEL_ONLY',
  providerId: undefined,
  modelName: '',
  systemPrompt: '',
  timeoutSeconds: 120,
  failurePolicy: 'FAIL_PROCESS',
  inputSchema: '',
  outputSchema: '',
  toolCodes: [],
  retrievalProfileVersionId: undefined,
})
const {
  inputSchemaFields,
  outputSchemaFields,
  reset: resetSchemaFields,
  buildInputSchema,
  buildOutputSchema,
  addInputSchemaField,
  addOutputSchemaField,
  removeInputSchemaField,
} = useAgentSchemaEditor()
const versionsQuery = useQuery({
  queryKey: computed(() => queryKeys.agentVersions(tenantCode.value, selectedAgent.value?.id || 0)),
  queryFn: () => agentApi.versions(selectedAgent.value!.id),
  enabled: computed(() => Boolean(selectedAgent.value?.id && versionDialogVisible.value)),
})
const versions = computed(() => versionsQuery.data.value ?? [])
const publishedMcpToolsQuery = useQuery({
  queryKey: computed(() => queryKeys.mcpPublishedTools(tenantCode.value)),
  queryFn: async (): Promise<PublishedMcpTool[]> => {
    const connectors = (await toolApi.list({ pageNum: 1, pageSize: 100 })).records
    const published = connectors.filter(
      (connector) =>
        connector.latestCatalogStatus === 'PUBLISHED' && connector.latestCatalogVersionId,
    )
    const groups = await Promise.all(
      published.map(async (connector) => {
        const tools = await toolApi.publishedTools(connector.latestCatalogVersionId!)
        return tools.map((tool) => ({
          ...tool,
          catalogVersionId: connector.latestCatalogVersionId!,
          connectorName: connector.connectorName,
          connectorCode: connector.connectorCode,
          connectorVersion: connector.connectorVersion,
        }))
      }),
    )
    return groups.flat()
  },
  enabled: computed(() =>
    Boolean(tenantCode.value && canManageAgents.value && versionEditorVisible.value),
  ),
})
const toolPolicy = ref(loadToolPolicy())
const policyScope = computed(() => {
  try {
    return policyContext(buildOutputSchema())
  } catch {
    return { ...policyContext(versionForm.outputSchema), resultFields: [] }
  }
})
const inputOptions = computed(() => selectableFields(inputSchemaFields.value))
const decisionField = computed(() =>
  outputSchemaFields.value.find(
    (field) => field.path.trim() === 'decision' && field.type === 'string',
  ),
)
const decisionValues = computed(() => decisionField.value?.choices ?? [])
const policyTools = computed(() => {
  const catalog = new Map(
    (publishedMcpToolsQuery.data.value ?? []).map((tool) => [
      tool.registryToolCode,
      tool.name + ' · ' + tool.connectorName,
    ]),
  )
  catalog.set('knowledge_search', '知识检索')
  catalog.set(DELEGATE_AGENT, '委派子 Agent')
  return (versionForm.toolCodes ?? []).map((value) => ({
    value,
    label: catalog.get(value) ?? value,
  }))
})
const policyError = computed(() => {
  if (toolPolicy.value.enabled && versionForm.executionMode !== 'PLATFORM_AGENT') {
    return '请先关闭工具策略，或将执行方式切回平台 Agent。'
  }
  return policyIssue(
    toolPolicy.value,
    versionForm.toolCodes ?? [],
    inputOptions.value.map((field) => field.value),
    decisionValues.value,
    { ...policyScope.value, parentTimeout: versionForm.timeoutSeconds },
  )
})
const retrievalProfilesQuery = useQuery({
  queryKey: computed(() => ['agent-retrieval-profiles', tenantCode.value]),
  queryFn: () => agentApi.retrievalProfiles(),
  enabled: computed(() => Boolean(tenantCode.value && versionEditorVisible.value)),
})
const hasDraft = computed(() => versions.value.some((item) => item.status === 'DRAFT'))
const createDraftMutation = useMutation({
  mutationFn: () => agentApi.createDraft(selectedAgent.value!.id),
  onSuccess: async (version) => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.agentVersions(tenantCode.value, selectedAgent.value!.id),
    })
    openVersionEditor(version)
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})
const saveVersionMutation = useMutation({
  mutationFn: async () => {
    if (policyError.value) throw new Error(policyError.value)
    const previousCodes = new Set<string>(editingVersion.value?.toolCodes || [])
    const nextCodes = new Set<string>(versionForm.toolCodes || [])
    const saved = await agentApi.updateDraft(selectedAgent.value!.id, editingVersion.value!.id, {
      ...versionForm,
      modelName: versionForm.modelName?.trim(),
      systemPrompt: versionForm.systemPrompt.trim(),
      inputSchema: buildInputSchema(),
      outputSchema: buildOutputSchema(),
      ...policyPayload(toolPolicy.value),
      toolCodes: [...nextCodes],
    })
    const snapshots = publishedMcpToolsQuery.data.value || []
    const snapshotByCode = new Map(snapshots.map((tool) => [tool.registryToolCode, tool]))
    await Promise.all([
      ...[...nextCodes]
        .filter((code) => !previousCodes.has(code) && code.startsWith('mcp:'))
        .map((code) => {
          const tool = snapshotByCode.get(code)
          return tool ? toolApi.bindToAgentVersion(saved.id, tool.snapshotId) : Promise.resolve()
        }),
      ...[...previousCodes]
        .filter((code) => !nextCodes.has(code) && code.startsWith('mcp:'))
        .map((code) => {
          const tool = snapshotByCode.get(code)
          return tool
            ? toolApi.unbindFromAgentVersion(saved.id, tool.snapshotId)
            : Promise.resolve()
        }),
    ])
    return saved
  },
  onSuccess: async () => {
    versionEditorVisible.value = false
    ElMessage.success('Agent 草稿已保存')
    await refreshVersions()
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})
const publishMutation = useMutation({
  mutationFn: (version: AgentVersion) => agentApi.publish(version.definitionId, version.id),
  onSuccess: async () => {
    ElMessage.success('Agent 版本已发布，配置已锁定')
    await Promise.all([
      refreshVersions(),
      queryClient.invalidateQueries({ queryKey: queryKeys.agents(tenantCode.value) }),
    ])
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

const providerDialogVisible = ref(false)
const editingProviderId = ref<number>()
const providerForm = reactive<AgentProviderCommand>({
  code: '',
  name: '',
  type: 'MOCK',
  baseUrl: '',
  defaultModel: '',
  credential: '',
  enabled: true,
})
const saveProviderMutation = useMutation({
  mutationFn: async () => {
    if (!providerForm.code.trim() || !providerForm.name.trim())
      throw new Error('Provider 编码和名称不能为空')
    const payload = {
      ...providerForm,
      code: providerForm.code.trim(),
      name: providerForm.name.trim(),
      baseUrl: providerForm.baseUrl?.trim(),
      defaultModel: providerForm.defaultModel?.trim(),
      credential: providerForm.credential?.trim(),
    }
    return editingProviderId.value
      ? agentProviderApi.update(editingProviderId.value, payload)
      : agentProviderApi.create(payload)
  },
  onSuccess: async () => {
    providerDialogVisible.value = false
    ElMessage.success(editingProviderId.value ? 'Provider 已更新' : 'Provider 已创建')
    await queryClient.invalidateQueries({ queryKey: queryKeys.agentProviders(tenantCode.value) })
  },
  onError: (error) => ElMessage.error(getErrorMessage(error)),
})

function searchAgents() {
  agentQuery.pageNum = 1
  const nextQuery = { ...agentQuery }
  const queryUnchanged = areQueryParamsEqual(appliedAgentQuery.value, nextQuery)
  appliedAgentQuery.value = nextQuery
  if (queryUnchanged) void agentsQuery.refetch()
}
function resetAgents() {
  Object.assign(agentQuery, { keyword: '', enabled: undefined, pageNum: 1 })
  searchAgents()
}
function changeAgentPage(pageNum: number, pageSize: number) {
  Object.assign(agentQuery, { pageNum, pageSize })
  appliedAgentQuery.value = { ...agentQuery }
}
function openAgentCreate() {
  editingAgentId.value = undefined
  Object.assign(agentForm, { code: '', name: '', description: '', enabled: true })
  agentDialogVisible.value = true
}
function openAgentEdit(agent: AgentDefinition) {
  editingAgentId.value = agent.id
  Object.assign(agentForm, {
    code: agent.code,
    name: agent.name,
    description: agent.description || '',
    enabled: agent.enabled,
  })
  agentDialogVisible.value = true
}
function openManualRun(agent: AgentDefinition) {
  manualRunAgent.value = agent
  manualRunInput.value = ''
  manualRunDialogVisible.value = true
}
function openVersions(agent: AgentDefinition) {
  selectedAgent.value = agent
  versionDialogVisible.value = true
}
function openVersionEditor(version: AgentVersion) {
  editingVersion.value = version
  Object.assign(versionForm, {
    executionMode: version.executionMode || 'MODEL_ONLY',
    providerId: version.providerId,
    modelName: version.modelName || '',
    systemPrompt: version.systemPrompt || '',
    timeoutSeconds: version.timeoutSeconds,
    failurePolicy: version.failurePolicy,
    inputSchema: version.inputSchema || '',
    outputSchema: version.outputSchema || '',
    toolCodes: [...(version.toolCodes || [])],
    retrievalProfileVersionId: version.retrievalProfileVersionId,
  })
  resetSchemaFields(version.inputSchema, version.outputSchema)
  toolPolicy.value = loadToolPolicy(version)
  versionEditorVisible.value = true
}

async function publishVersion(version: AgentVersion) {
  let notice = ''
  const agent = selectedAgent.value
  if (agent && hasAccess(authStore.user, reviewAccess)) {
    try {
      notice = reviewSummary(await listReviews(), agent.code, String(version.id))
    } catch {
      notice = '未能核对回归结果。'
    }
    if (selectedAgent.value !== agent || !versionDialogVisible.value) return
  }

  const confirmed = await confirmAction(
    `${notice}发布版本 ${version.version} 后配置将不可修改，后续变更需要创建新版本。是否继续？`,
    '发布 Agent 版本',
    { confirmButtonText: '发布', cancelButtonText: '取消', type: 'warning' },
  )
  if (confirmed) publishMutation.mutate(version)
}
async function refreshVersions() {
  if (!selectedAgent.value) return
  await queryClient.invalidateQueries({
    queryKey: queryKeys.agentVersions(tenantCode.value, selectedAgent.value.id),
  })
}

function searchProviders() {
  providerQuery.pageNum = 1
  const nextQuery = { ...providerQuery }
  const queryUnchanged = areQueryParamsEqual(appliedProviderQuery.value, nextQuery)
  appliedProviderQuery.value = nextQuery
  if (queryUnchanged) void providersQuery.refetch()
}
function resetProviders() {
  Object.assign(providerQuery, { keyword: '', enabled: undefined, pageNum: 1 })
  searchProviders()
}
function changeProviderPage(pageNum: number, pageSize: number) {
  Object.assign(providerQuery, { pageNum, pageSize })
  appliedProviderQuery.value = { ...providerQuery }
}
function openProviderCreate() {
  editingProviderId.value = undefined
  Object.assign(providerForm, {
    code: '',
    name: '',
    type: 'MOCK',
    baseUrl: '',
    defaultModel: '',
    credential: '',
    enabled: true,
  })
  providerDialogVisible.value = true
}
function openProviderEdit(provider: AgentProvider) {
  editingProviderId.value = provider.id
  Object.assign(providerForm, {
    code: provider.code,
    name: provider.name,
    type: provider.type,
    baseUrl: provider.baseUrl || '',
    defaultModel: provider.defaultModel || '',
    credential: '',
    enabled: provider.enabled,
  })
  providerDialogVisible.value = true
}

function searchRuns() {
  runQuery.pageNum = 1
  const nextQuery = { ...runQuery }
  const queryUnchanged = areQueryParamsEqual(appliedRunQuery.value, nextQuery)
  appliedRunQuery.value = nextQuery
  if (queryUnchanged) void runsQuery.refetch()
}
function resetRuns() {
  Object.assign(runQuery, { keyword: '', status: undefined, pageNum: 1 })
  searchRuns()
}
function changeRunPage(pageNum: number, pageSize: number) {
  Object.assign(runQuery, { pageNum, pageSize })
  appliedRunQuery.value = { ...runQuery }
}
function openRunDetail(run: AgentRun | number) {
  selectedRunId.value = typeof run === 'number' ? run : run.id
  runDetailVisible.value = true
}

function providerTypeLabel(type: AgentProviderType) {
  return type === 'MOCK' ? 'Mock（测试）' : 'OpenAI 兼容'
}
function failurePolicyLabel(policy: AgentFailurePolicy) {
  return { FAIL_PROCESS: '终止流程', CONTINUE_EMPTY: '空结果继续', MANUAL_REVIEW: '转人工处理' }[
    policy
  ]
}
function snapshotField(snapshot: string | undefined, field: string) {
  if (!snapshot) return ''
  try {
    const value = JSON.parse(snapshot) as Record<string, unknown>
    return typeof value[field] === 'string' ? value[field] : JSON.stringify(value[field] ?? '')
  } catch {
    return snapshot
  }
}

function recoveryActionLabel(action: string) {
  return (
    {
      RETRY_PROVIDER: 'Provider 重试',
      REPAIR_OUTPUT: '修复输出',
      REPAIR_TOOL_CALL: '修复工具调用',
      WAIT_FOR_REVIEW: '等待人工处理',
      FIX_CONFIGURATION: '修复配置',
      REJECT_BUSINESS: '业务拒绝',
      TERMINATE: '终止运行',
    }[action] || action
  )
}

function failureCategoryLabel(category: string) {
  return (
    {
      PROVIDER_TRANSIENT: 'Provider 临时故障',
      PROVIDER_PERMANENT: 'Provider 永久故障',
      OUTPUT_CONTRACT: '输出契约错误',
      TOOL_PROTOCOL: '工具协议错误',
      INPUT_CONTRACT: '输入契约错误',
      CONFIGURATION: '配置错误',
      RESULT_POLICY: '结果策略拒绝',
      BUSINESS_REJECTION: '业务拒绝',
      EXECUTION_UNEXPECTED: '未分类执行异常',
      DEADLINE: '超过截止时间',
    }[category] || category
  )
}
</script>

<template>
  <DirectoryPageShell class="agent-management-page" workspace>
    <PageHeader
      eyebrow="Agent Runtime"
      title="Agent 中心"
      description="管理租户级 Agent、不可变版本和模型 Provider，并追踪每一次可靠执行。"
    />

    <section
      class="agent-overview governance-rail governance-rail--overview-cards"
      aria-label="Agent 能力概览"
    >
      <div class="governance-rail__item">
        <span class="overview-icon"><Bot :size="19" /></span>
        <p class="governance-rail__copy">
          <strong>定义与版本</strong><small>配置提示词、模型和失败策略</small>
        </p>
      </div>
      <div class="governance-rail__item">
        <span class="overview-icon tone-purple"><ServerCog :size="19" /></span>
        <p class="governance-rail__copy">
          <strong>Provider</strong><small>隔离地址、模型与加密凭证</small>
        </p>
      </div>
      <div class="governance-rail__item">
        <span class="overview-icon tone-green"><CirclePlay :size="19" /></span>
        <p class="governance-rail__copy">
          <strong>运行记录</strong><small>查看状态、流程关联与错误分类</small>
        </p>
      </div>
      <div class="governance-rail__item">
        <span class="overview-icon tone-amber"><ShieldCheck :size="19" /></span>
        <p class="governance-rail__copy">
          <strong>安全边界</strong><small>密钥不回显，所有数据按租户隔离</small>
        </p>
      </div>
    </section>

    <section class="agent-workspace">
      <el-tabs v-model="activeTab" class="agent-tabs workspace-tabs">
        <el-tab-pane v-if="canManageAgents" label="Agent 定义" name="agents">
          <div class="agent-tab-content">
            <QueryPanel aria-label="Agent 定义查询">
              <el-form class="filter-form filter-form--agent" inline @submit.prevent="searchAgents">
                <el-form-item label="关键词"
                  ><el-input v-model="agentQuery.keyword" clearable placeholder="Agent 编码或名称"
                /></el-form-item>
                <el-form-item label="状态"
                  ><el-select v-model="agentQuery.enabled" clearable
                    ><el-option label="启用" :value="true" /><el-option
                      label="禁用"
                      :value="false" /></el-select
                ></el-form-item>
                <el-form-item class="filter-form__actions"
                  ><el-button type="primary" native-type="submit"
                    ><Search :size="16" />查询</el-button
                  ><el-button @click="resetAgents"
                    ><RefreshCw :size="16" />重置</el-button
                  ></el-form-item
                >
              </el-form>
              <el-button class="page-primary-action" type="primary" @click="openAgentCreate"
                ><Plus :size="17" />新建 Agent</el-button
              >
            </QueryPanel>
            <DataTablePanel class="agent-table-panel">
              <el-table
                v-loading="agentsQuery.isFetching.value"
                :data="agentsQuery.data.value?.records ?? []"
                height="100%"
              >
                <el-table-column label="Agent" min-width="230"
                  ><template #default="{ row }"
                    ><div class="agent-name-cell">
                      <span>{{ row.name.slice(0, 1).toUpperCase() }}</span>
                      <p>
                        <strong>{{ row.name }}</strong
                        ><small>{{ row.code }}</small>
                      </p>
                    </div></template
                  ></el-table-column
                >
                <el-table-column label="已发布版本" width="125" header-align="center"
                  ><template #default="{ row }"
                    ><TableTagCell>
                      <StatusBadge
                        variant="version"
                        class="version-status-badge"
                        v-if="row.publishedVersion"
                        status="PUBLISHED"
                        :label="formatVersion(row.publishedVersion)"
                      />
                      <span v-else>—</span>
                    </TableTagCell>
                  </template></el-table-column
                >
                <el-table-column label="草稿版本" width="125" header-align="center"
                  ><template #default="{ row }"
                    ><TableTagCell>
                      <StatusBadge
                        variant="version"
                        class="version-status-badge"
                        v-if="row.latestVersion && row.latestVersion !== row.publishedVersion"
                        status="DRAFT"
                        :label="formatVersion(row.latestVersion)"
                      />
                      <span v-else>—</span>
                    </TableTagCell>
                  </template></el-table-column
                >
                <el-table-column
                  prop="description"
                  label="说明"
                  min-width="240"
                  show-overflow-tooltip
                />
                <el-table-column
                  class-name="agent-status-column"
                  label="状态"
                  width="110"
                  align="center"
                  header-align="center"
                  ><template #default="{ row }"><StatusBadge :status="row.enabled" /></template
                ></el-table-column>
                <el-table-column label="更新时间" width="175"
                  ><template #default="{ row }">{{
                    formatDateTime(row.updatedAt)
                  }}</template></el-table-column
                >
                <el-table-column label="操作" width="330" fixed="right"
                  ><template #default="{ row }"
                    ><el-button
                      v-if="canExecuteRuns"
                      link
                      type="primary"
                      :disabled="!row.publishedVersion || !row.enabled"
                      @click="openManualRun(row)"
                      >测试运行</el-button
                    ><el-button link type="primary" @click="openVersions(row)">版本管理</el-button
                    ><el-button link type="primary" @click="openAgentEdit(row)">编辑</el-button
                    ><el-button
                      v-if="canManageAgents"
                      link
                      type="danger"
                      :disabled="deleteAgentMutation.isPending.value"
                      @click="deleteAgent(row)"
                      >删除</el-button
                    ></template
                  ></el-table-column
                >
                <template #empty
                  ><ListEmptyState
                    title="尚未创建 Agent"
                    description="先创建 Agent，再配置并发布第一个版本。"
                    :icon="Bot"
                /></template>
              </el-table>
              <template #footer>
                <TablePagination
                  v-model:current-page="agentQuery.pageNum"
                  v-model:page-size="agentQuery.pageSize"
                  :total="agentsQuery.data.value?.total ?? 0"
                  :page-sizes="[10, 20, 50]"
                  aria-label="Agent 定义分页"
                  @change="changeAgentPage"
                />
              </template>
            </DataTablePanel>
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="canManageAgents" label="Provider 配置" name="providers">
          <div class="agent-tab-content">
            <QueryPanel aria-label="Provider 查询">
              <el-form
                class="filter-form filter-form--agent"
                inline
                @submit.prevent="searchProviders"
              >
                <el-form-item label="关键词"
                  ><el-input
                    v-model="providerQuery.keyword"
                    clearable
                    placeholder="Provider 编码或名称"
                /></el-form-item>
                <el-form-item label="状态"
                  ><el-select v-model="providerQuery.enabled" clearable
                    ><el-option label="启用" :value="true" /><el-option
                      label="禁用"
                      :value="false" /></el-select
                ></el-form-item>
                <el-form-item class="filter-form__actions"
                  ><el-button type="primary" native-type="submit"
                    ><Search :size="16" />查询</el-button
                  ><el-button @click="resetProviders"
                    ><RefreshCw :size="16" />重置</el-button
                  ></el-form-item
                >
              </el-form>
              <el-button class="page-primary-action" type="primary" @click="openProviderCreate"
                ><Plus :size="17" />新建 Provider</el-button
              >
            </QueryPanel>
            <DataTablePanel class="agent-table-panel">
              <AgentProviderTable
                :rows="providersQuery.data.value?.records ?? []"
                :loading="providersQuery.isFetching.value"
                :provider-type-label="providerTypeLabel"
                @edit="openProviderEdit"
              />
              <template #footer>
                <TablePagination
                  v-model:current-page="providerQuery.pageNum"
                  v-model:page-size="providerQuery.pageSize"
                  :total="providersQuery.data.value?.total ?? 0"
                  :page-sizes="[10, 20, 50]"
                  aria-label="Provider 分页"
                  @change="changeProviderPage"
                />
              </template>
            </DataTablePanel>
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="canReadRuns" label="运行记录" name="runs">
          <div class="agent-tab-content agent-tab-content--runtime">
            <section class="runtime-overview" aria-label="Agent 运行态势">
              <MetricCard :value="runtimeOverviewQuery.data.value?.queued ?? 0" label="排队中">
                <template #icon>Q</template>
              </MetricCard>
              <MetricCard :value="runtimeOverviewQuery.data.value?.running ?? 0" label="运行中">
                <template #icon>▶</template>
              </MetricCard>
              <MetricCard
                :value="runtimeOverviewQuery.data.value?.paused ?? 0"
                label="已暂停"
                tone="warning"
              >
                <template #icon>Ⅱ</template>
              </MetricCard>
              <MetricCard
                :value="runtimeOverviewQuery.data.value?.reviewRequired ?? 0"
                label="等待人工"
                tone="warning"
              >
                <template #icon>!</template>
              </MetricCard>
              <MetricCard
                :value="runtimeOverviewQuery.data.value?.failedLast24Hours ?? 0"
                label="24h 失败"
                tone="warning"
              >
                <template #icon>×</template>
              </MetricCard>
              <p
                v-if="runtimeOverviewQuery.data.value?.pauseRequested"
                class="runtime-overview__notice"
              >
                {{ runtimeOverviewQuery.data.value.pauseRequested }} 个运行正在等待安全检查点暂停
              </p>
              <p
                v-if="runtimeOverviewQuery.data.value?.expiredLeases"
                class="runtime-overview__alert"
              >
                {{ runtimeOverviewQuery.data.value.expiredLeases }}
                个运行租约已过期，恢复任务将自动接管
              </p>
            </section>
            <QueryPanel aria-label="Agent 运行记录查询">
              <el-form class="filter-form filter-form--agent" inline @submit.prevent="searchRuns">
                <el-form-item label="关键词"
                  ><el-input v-model="runQuery.keyword" clearable placeholder="Agent、流程实例"
                /></el-form-item>
                <el-form-item label="状态"
                  ><el-select v-model="runQuery.status" clearable
                    ><el-option
                      v-for="status in agentRunStatuses"
                      :key="status"
                      :label="getStatusLabel(status)"
                      :value="status" /></el-select
                ></el-form-item>
                <el-form-item class="filter-form__actions"
                  ><el-button type="primary" native-type="submit"
                    ><Search :size="16" />查询</el-button
                  ><el-button @click="resetRuns"
                    ><RefreshCw :size="16" />重置</el-button
                  ></el-form-item
                >
              </el-form>
            </QueryPanel>
            <DataTablePanel class="agent-table-panel">
              <el-table
                class="agent-run-table"
                v-loading="runsQuery.isFetching.value"
                :data="runsQuery.data.value?.records ?? []"
                height="100%"
              >
                <el-table-column label="运行编号" width="110"
                  ><template #default="{ row }">#{{ row.id }}</template></el-table-column
                >
                <el-table-column label="Agent" min-width="190"
                  ><template #default="{ row }"
                    ><strong>{{ row.agentName }}</strong>
                    <div v-if="row.parentRunId" class="cell-secondary">
                      子任务 · 主任务 #{{ row.parentRunId }}
                    </div>
                    <div class="cell-secondary">
                      {{ row.agentCode }} · 版本 {{ row.agentVersion }}
                    </div></template
                  ></el-table-column
                >
                <el-table-column label="状态" width="115" align="center" header-align="center"
                  ><template #default="{ row }"><StatusBadge :status="row.status" /></template
                ></el-table-column>
                <el-table-column prop="processInstanceId" label="流程实例" min-width="180"
                  ><template #default="{ row }">{{
                    row.processInstanceId || '—'
                  }}</template></el-table-column
                >
                <el-table-column prop="activityId" label="流程节点" min-width="150"
                  ><template #default="{ row }">{{
                    row.activityId || '—'
                  }}</template></el-table-column
                >
                <el-table-column prop="errorCode" label="错误分类" min-width="150"
                  ><template #default="{ row }">{{
                    row.errorCode || '—'
                  }}</template></el-table-column
                >
                <el-table-column label="创建时间" width="175"
                  ><template #default="{ row }">{{
                    formatDateTime(row.createdAt)
                  }}</template></el-table-column
                >
                <el-table-column label="操作" width="90" fixed="right"
                  ><template #default="{ row }"
                    ><el-button link type="primary" @click="openRunDetail(row)"
                      >详情</el-button
                    ></template
                  ></el-table-column
                >
                <template #empty
                  ><ListEmptyState
                    title="暂无运行记录"
                    description="测试运行或流程节点执行后，会在这里留下完整审计记录。"
                    :icon="CirclePlay"
                /></template>
              </el-table>
              <template #footer>
                <TablePagination
                  v-model:current-page="runQuery.pageNum"
                  v-model:page-size="runQuery.pageSize"
                  :total="runsQuery.data.value?.total ?? 0"
                  :page-sizes="[10, 20, 50]"
                  aria-label="运行记录分页"
                  @change="changeRunPage"
                />
              </template>
            </DataTablePanel>
          </div>
        </el-tab-pane>
      </el-tabs>
    </section>

    <el-dialog
      v-model="manualRunDialogVisible"
      :title="`测试运行 · ${manualRunAgent?.name || ''}`"
      width="620px"
      destroy-on-close
    >
      <div class="manual-run-intro">
        <CirclePlay :size="20" />
        <p>
          <strong>执行已发布版本</strong>
          <span>本次请求会创建正式 AgentRun，并记录 Attempt、模型调用和状态历史。</span>
        </p>
      </div>
      <el-form label-position="top">
        <el-form-item label="测试输入" required>
          <el-input
            v-model="manualRunInput"
            type="textarea"
            :rows="7"
            maxlength="20000"
            show-word-limit
            placeholder="输入一段真实业务内容，用于验证 Prompt 和模型响应"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="manualRunDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :disabled="!manualRunInput.trim()"
          :loading="submitManualRunMutation.isPending.value"
          @click="submitManualRunMutation.mutate()"
        >
          <CirclePlay :size="16" />开始测试
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      v-model="runDetailVisible"
      :title="`运行详情 #${selectedRunId || ''}`"
      size="min(880px, 100vw)"
    >
      <div v-loading="runDetailQuery.isFetching.value" class="run-detail">
        <template v-if="runDetailQuery.data.value">
          <section class="run-summary-card">
            <div>
              <small>Agent</small>
              <strong>{{ runDetailQuery.data.value.run.agentName }}</strong>
              <span class="run-summary-card__meta"
                >{{ runDetailQuery.data.value.run.agentCode }} · 版本
                {{ runDetailQuery.data.value.run.agentVersion }}</span
              >
            </div>
            <div class="run-status-summary">
              <small>执行状态</small>
              <StatusBadge :status="runDetailQuery.data.value.run.status" />
            </div>
            <div>
              <small>关联流程</small>
              <strong>{{ runDetailQuery.data.value.run.processInstanceId || '未关联' }}</strong>
              <span class="run-summary-card__meta">{{
                runDetailQuery.data.value.run.activityId || '—'
              }}</span>
            </div>
          </section>

          <FamilyBudgetSummary
            v-if="runDetailQuery.data.value.graphTrace?.familyBudget"
            :budget="runDetailQuery.data.value.graphTrace.familyBudget"
          />
          <RunFamily :detail="runDetailQuery.data.value" @open="openRunDetail" />

          <section class="run-diagnostics-card">
            <div>
              <small>Trace ID</small>
              <code>{{ runDetailQuery.data.value.run.traceId || '—' }}</code>
            </div>
            <div>
              <small>当前 Attempt</small>
              <strong>{{ runDetailQuery.data.value.attempts.at(-1)?.attemptNo || '—' }}</strong>
            </div>
            <div>
              <small>当前 Step</small>
              <strong>{{ runDetailQuery.data.value.steps.at(-1)?.stepType || '—' }}</strong>
            </div>
            <div>
              <small>恢复状态</small>
              <strong>{{
                runDetailQuery.data.value.recoveryDecisions.at(-1)?.requiresHumanReview
                  ? '等待人工处理'
                  : runDetailQuery.data.value.recoveryDecisions.at(-1)?.retryScheduled
                    ? '已安排恢复'
                    : runDetailQuery.data.value.recoveryDecisions.length
                      ? '已完成决策'
                      : '未产生决策'
              }}</strong>
            </div>
          </section>

          <section
            v-if="
              canExecuteRuns &&
              ['QUEUED', 'RUNNING', 'PAUSED'].includes(runDetailQuery.data.value.run.status)
            "
            class="run-operations-card"
          >
            <span>
              {{
                runDetailQuery.data.value.run.status === 'PAUSED'
                  ? '运行已停在持久化安全边界，可从最近检查点恢复'
                  : isChildRun
                    ? '可暂停当前子任务，主任务的截止时间保持不变'
                    : '可协作式暂停或取消当前运行'
              }}
            </span>
            <el-button
              v-if="['QUEUED', 'RUNNING'].includes(runDetailQuery.data.value.run.status)"
              type="warning"
              plain
              size="small"
              :loading="pauseAgentRunMutation.isPending.value"
              @click="pauseActiveRun"
            >
              暂停运行
            </el-button>
            <el-button
              v-else
              type="primary"
              plain
              size="small"
              :loading="resumeAgentRunMutation.isPending.value"
              @click="resumePausedRun"
            >
              恢复运行
            </el-button>
            <el-button
              v-if="!isChildRun"
              type="danger"
              plain
              size="small"
              :loading="cancelAgentRunMutation.isPending.value"
              @click="cancelActiveRun"
            >
              取消运行
            </el-button>
          </section>

          <section
            v-if="
              runDetailQuery.data.value.payload.outputSnapshotJson ||
              runDetailQuery.data.value.run.errorCode ||
              recovery === 'new-test'
            "
            class="run-result-card"
          >
            <small>执行结果</small>
            <RunSnapshot
              v-if="runDetailQuery.data.value.payload.outputSnapshotJson"
              :snapshot="runDetailQuery.data.value.payload.outputSnapshotJson"
            />
            <el-alert
              v-if="runDetailQuery.data.value.run.errorCode || recovery === 'new-test'"
              :type="
                getAgentErrorPresentation(runDetailQuery.data.value.run.errorCode)?.action ===
                'CONFIGURATION'
                  ? 'warning'
                  : 'error'
              "
              :closable="false"
            >
              <template #title>
                <span class="run-error-title">
                  {{
                    getAgentErrorPresentation(runDetailQuery.data.value.run.errorCode)?.title ||
                    'Agent 执行未完成'
                  }}
                </span>
              </template>
              <div class="run-error-detail">
                <span>
                  {{
                    getAgentErrorPresentation(runDetailQuery.data.value.run.errorCode)
                      ?.description || '系统已记录本次失败，请联系管理员。'
                  }}
                </span>
                <span class="run-error-action">
                  {{
                    getAgentErrorPresentation(runDetailQuery.data.value.run.errorCode)?.actionLabel
                  }}
                  · {{ runDetailQuery.data.value.run.errorCode }}
                </span>
                <el-button
                  v-if="canExecuteRuns && recovery === 'retry'"
                  type="warning"
                  plain
                  size="small"
                  :loading="retryAgentRunMutation.isPending.value"
                  @click="retryFailedRun"
                >
                  修复后重新执行
                </el-button>
                <template v-else-if="recovery === 'new-test'">
                  <span
                    >此 LangGraph
                    运行已结束，无法原地重试。请核对已发布版本和输入后另行发起测试。</span
                  >
                  <el-button
                    v-if="canExecuteRuns && canManageAgents"
                    type="primary"
                    plain
                    size="small"
                    @click="findAgentForNewTest"
                    >前往 Agent 定义</el-button
                  >
                </template>
                <router-link
                  v-if="runDetailQuery.data.value.run.processInstanceId"
                  :to="`/process-instances/${runDetailQuery.data.value.run.processInstanceId}`"
                >
                  查看流程与人工任务
                </router-link>
              </div>
            </el-alert>
          </section>

          <section
            v-if="
              runDetailQuery.data.value.run.status !== 'SUCCEEDED' &&
              runDetailQuery.data.value.recoveryDecisions.length
            "
            class="run-recovery-card"
          >
            <div class="run-recovery-card__heading">
              <div>
                <small>运维处理建议</small>
                <strong>{{
                  getAgentErrorPresentation(
                    runDetailQuery.data.value.recoveryDecisions.at(-1)?.errorCode ||
                      runDetailQuery.data.value.run.errorCode,
                  )?.actionLabel || '请根据恢复决策处理'
                }}</strong>
              </div>
              <StatusBadge
                :status="
                  runDetailQuery.data.value.recoveryDecisions.at(-1)?.requiresHumanReview
                    ? 'WAIT_FOR_REVIEW'
                    : runDetailQuery.data.value.recoveryDecisions.at(-1)?.retryScheduled
                      ? 'RETRY_SCHEDULED'
                      : 'DECISION_RECORDED'
                "
                :label="
                  runDetailQuery.data.value.recoveryDecisions.at(-1)?.requiresHumanReview
                    ? '等待人工'
                    : runDetailQuery.data.value.recoveryDecisions.at(-1)?.retryScheduled
                      ? '已安排重试'
                      : '已记录'
                "
                :tone="
                  runDetailQuery.data.value.recoveryDecisions.at(-1)?.requiresHumanReview
                    ? 'warning'
                    : runDetailQuery.data.value.recoveryDecisions.at(-1)?.retryScheduled
                      ? 'primary'
                      : 'info'
                "
              />
            </div>
            <p class="run-recovery-card__reason">
              {{ runDetailQuery.data.value.recoveryDecisions.at(-1)?.reason }}
            </p>
            <dl class="run-recovery-card__facts">
              <div>
                <dt>失败分类</dt>
                <dd>{{ runDetailQuery.data.value.recoveryDecisions.at(-1)?.failureCategory }}</dd>
              </div>
              <div>
                <dt>错误码</dt>
                <dd>{{ runDetailQuery.data.value.recoveryDecisions.at(-1)?.errorCode }}</dd>
              </div>
              <div>
                <dt>处理原则</dt>
                <dd>
                  {{
                    runDetailQuery.data.value.recoveryDecisions.at(-1)?.retryScheduled
                      ? '系统将按重试预算继续处理'
                      : runDetailQuery.data.value.recoveryDecisions.at(-1)?.requiresHumanReview
                        ? '修复配置或依赖后，由有权限的操作人员重新执行'
                        : '按照记录的恢复决策继续处理'
                  }}
                </dd>
              </div>
            </dl>
          </section>

          <GraphRunTrace
            v-if="runDetailQuery.data.value.graphTrace"
            :detail="runDetailQuery.data.value"
          />
          <el-tabs v-else class="run-detail-tabs">
            <el-tab-pane label="输入与输出">
              <div class="run-payload-grid">
                <article>
                  <strong>测试输入</strong>
                  <pre>{{
                    snapshotField(runDetailQuery.data.value.payload.inputSnapshotJson, 'input') ||
                    '—'
                  }}</pre>
                </article>
                <article>
                  <strong>模型输出</strong>
                  <pre>{{
                    snapshotField(
                      runDetailQuery.data.value.payload.outputSnapshotJson,
                      'content',
                    ) || '等待执行结果'
                  }}</pre>
                </article>
              </div>
            </el-tab-pane>
            <el-tab-pane :label="`执行尝试 (${runDetailQuery.data.value.attempts.length})`">
              <el-table :data="runDetailQuery.data.value.attempts" size="small">
                <el-table-column prop="attemptNo" label="次数" width="70" />
                <el-table-column label="状态" width="110">
                  <template #default="{ row }"><StatusBadge :status="row.status" /></template>
                </el-table-column>
                <el-table-column prop="errorCode" label="错误分类" min-width="140">
                  <template #default="{ row }">{{ row.errorCode || '—' }}</template>
                </el-table-column>
                <el-table-column label="开始时间" width="175">
                  <template #default="{ row }">{{ formatDateTime(row.startedAt) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`模型调用 (${runDetailQuery.data.value.modelInvocations.length})`">
              <el-table :data="runDetailQuery.data.value.modelInvocations" size="small">
                <el-table-column prop="providerName" label="Provider" min-width="130" />
                <el-table-column prop="actualModel" label="实际模型" min-width="150">
                  <template #default="{ row }">{{
                    row.actualModel || row.requestedModel
                  }}</template>
                </el-table-column>
                <el-table-column label="状态" width="105">
                  <template #default="{ row }"><StatusBadge :status="row.status" /></template>
                </el-table-column>
                <el-table-column label="Token" width="115">
                  <template #default="{ row }"
                    >{{ row.inputTokens }} / {{ row.outputTokens }}</template
                  >
                </el-table-column>
                <el-table-column label="耗时" width="100">
                  <template #default="{ row }">{{ row.latencyMillis ?? '—' }} ms</template>
                </el-table-column>
                <el-table-column prop="errorCode" label="错误分类" min-width="160">
                  <template #default="{ row }">{{ row.errorCode || '—' }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`执行步骤 (${runDetailQuery.data.value.steps.length})`">
              <el-table :data="runDetailQuery.data.value.steps" size="small">
                <el-table-column prop="sequenceNo" label="序号" width="70" />
                <el-table-column prop="stepType" label="步骤类型" min-width="150" />
                <el-table-column label="状态" width="110">
                  <template #default="{ row }"><StatusBadge :status="row.status" /></template>
                </el-table-column>
                <el-table-column prop="errorCode" label="错误分类" min-width="140">
                  <template #default="{ row }">{{ row.errorCode || '—' }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`检查点 (${runDetailQuery.data.value.checkpoints.length})`">
              <div v-if="runDetailQuery.data.value.checkpoints.length" class="checkpoint-list">
                <article
                  v-for="checkpoint in runDetailQuery.data.value.checkpoints"
                  :key="checkpoint.id"
                >
                  <header>
                    <strong>#{{ checkpoint.sequenceNo }} {{ checkpoint.checkpointType }}</strong>
                    <span>{{ formatDateTime(checkpoint.createdAt) }}</span>
                  </header>
                  <RunSnapshot :snapshot="checkpoint.snapshotJson" />
                </article>
              </div>
              <ListEmptyState
                v-else
                compact
                title="暂无检查点"
                description="本次运行尚未生成恢复检查点。"
              />
            </el-tab-pane>
            <el-tab-pane :label="`状态历史 (${runDetailQuery.data.value.stateHistory.length})`">
              <div v-if="runDetailQuery.data.value.stateHistory.length" class="state-history-panel">
                <div class="state-history-guide">
                  <strong>状态演进</strong>
                  <span>按时间从早到晚 · 上 → 下</span>
                </div>
                <el-timeline class="state-history-timeline">
                  <el-timeline-item
                    v-for="history in runDetailQuery.data.value.stateHistory"
                    :key="history.id"
                    :timestamp="formatDateTime(history.createdAt)"
                  >
                    <div class="state-transition">
                      <StatusBadge :status="history.oldStatus" />
                      <span>→</span>
                      <StatusBadge :status="history.newStatus" />
                    </div>
                    <p>
                      {{ history.reasonCode }} · {{ history.operatorType }} /
                      {{ history.operatorId }}
                    </p>
                    <small>Trace ID：{{ history.traceId }}</small>
                  </el-timeline-item>
                </el-timeline>
              </div>
              <ListEmptyState
                v-else
                compact
                title="暂无状态变更"
                description="运行状态变化后会记录在这里。"
              />
            </el-tab-pane>
            <el-tab-pane
              :label="`恢复决策 (${runDetailQuery.data.value.recoveryDecisions.length})`"
            >
              <el-table :data="runDetailQuery.data.value.recoveryDecisions" size="small">
                <el-table-column label="失败分类" min-width="150">
                  <template #default="{ row }">{{
                    failureCategoryLabel(row.failureCategory)
                  }}</template>
                </el-table-column>
                <el-table-column label="恢复动作" min-width="140">
                  <template #default="{ row }">{{ recoveryActionLabel(row.action) }}</template>
                </el-table-column>
                <el-table-column label="状态" width="130">
                  <template #default="{ row }">
                    <StatusBadge
                      :status="
                        row.requiresHumanReview
                          ? 'WAITING_FOR_REVIEW'
                          : row.retryScheduled
                            ? 'RETRYING'
                            : 'DECIDED'
                      "
                      :label="
                        row.requiresHumanReview
                          ? '等待人工'
                          : row.retryScheduled
                            ? '已安排重试'
                            : '已决策'
                      "
                      :tone="
                        row.requiresHumanReview
                          ? 'warning'
                          : row.retryScheduled
                            ? 'primary'
                            : 'success'
                      "
                    />
                  </template>
                </el-table-column>
                <el-table-column prop="reason" label="处理说明" min-width="300" />
                <el-table-column label="时间" width="175">
                  <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </template>
        <div v-else-if="runDetailQuery.isError.value" class="run-detail-state">
          <el-alert type="error" title="运行详情加载失败" :closable="false">
            <p>{{ getErrorMessage(runDetailQuery.error.value) }}</p>
            <el-button type="primary" size="small" @click="runDetailQuery.refetch()">
              重新加载
            </el-button>
          </el-alert>
        </div>
        <div v-else class="run-detail-state">
          <el-empty description="暂无运行详情" />
        </div>
      </div>
    </el-drawer>

    <el-dialog
      v-model="agentDialogVisible"
      :title="editingAgentId ? '编辑 Agent' : '新建 Agent'"
      width="560px"
    >
      <el-form class="dialog-form" label-position="top">
        <el-form-item label="Agent 编码" required
          ><el-input
            v-model="agentForm.code"
            :disabled="Boolean(editingAgentId)"
            maxlength="64"
            placeholder="例如 expense_review"
        /></el-form-item>
        <el-form-item label="Agent 名称" required
          ><el-input v-model="agentForm.name" maxlength="128" placeholder="面向业务用户的名称"
        /></el-form-item>
        <el-form-item label="说明"
          ><el-input
            v-model="agentForm.description"
            type="textarea"
            :rows="3"
            maxlength="512"
            show-word-limit
        /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="agentForm.enabled" /></el-form-item>
      </el-form>
      <template #footer
        ><el-button @click="agentDialogVisible = false">取消</el-button
        ><el-button
          type="primary"
          :loading="saveAgentMutation.isPending.value"
          @click="saveAgentMutation.mutate()"
          >保存</el-button
        ></template
      >
    </el-dialog>

    <el-dialog
      v-model="providerDialogVisible"
      :title="editingProviderId ? '编辑 Provider' : '新建 Provider'"
      width="620px"
    >
      <el-form class="dialog-form" label-position="top">
        <div class="agent-form-grid">
          <el-form-item label="Provider 编码" required
            ><el-input
              v-model="providerForm.code"
              :disabled="Boolean(editingProviderId)"
              maxlength="64"
              placeholder="例如 mock_local" /></el-form-item
          ><el-form-item label="Provider 名称" required
            ><el-input v-model="providerForm.name" maxlength="128"
          /></el-form-item>
        </div>
        <el-form-item label="Provider 类型" required
          ><el-radio-group v-model="providerForm.type"
            ><el-radio-button value="MOCK">Mock（测试）</el-radio-button
            ><el-radio-button value="OPENAI_COMPATIBLE"
              >OpenAI 兼容</el-radio-button
            ></el-radio-group
          ></el-form-item
        >
        <template v-if="providerForm.type === 'OPENAI_COMPATIBLE'">
          <el-form-item label="API Base URL" required
            ><el-input v-model="providerForm.baseUrl" placeholder="https://api.example.com/v1"
          /></el-form-item>
          <el-form-item label="默认模型"
            ><el-input v-model="providerForm.defaultModel" placeholder="例如 gpt-5-mini"
          /></el-form-item>
          <el-form-item :label="editingProviderId ? '更换 API Key' : 'API Key'"
            ><el-input
              v-model="providerForm.credential"
              type="password"
              show-password
              autocomplete="new-password"
              :placeholder="editingProviderId ? '留空表示保留现有凭证' : '密钥将由后端加密保存'"
            />
            <div class="form-help">
              保存后前端无法读取明文，只显示是否已配置和末四位提示。
            </div></el-form-item
          >
        </template>
        <el-form-item label="启用"><el-switch v-model="providerForm.enabled" /></el-form-item>
      </el-form>
      <template #footer
        ><el-button @click="providerDialogVisible = false">取消</el-button
        ><el-button
          type="primary"
          :loading="saveProviderMutation.isPending.value"
          @click="saveProviderMutation.mutate()"
          >保存</el-button
        ></template
      >
    </el-dialog>

    <el-dialog
      v-model="versionDialogVisible"
      :title="`${selectedAgent?.name || ''} · 版本管理`"
      width="880px"
    >
      <div class="version-toolbar">
        <p>已发布版本不可修改；调整提示词、模型或策略时创建新草稿。</p>
        <el-button
          type="primary"
          :disabled="hasDraft"
          :loading="createDraftMutation.isPending.value"
          @click="createDraftMutation.mutate()"
          ><Plus :size="16" />创建新版本</el-button
        >
      </div>
      <el-table v-loading="versionsQuery.isFetching.value" :data="versions">
        <el-table-column label="版本" width="100"
          ><template #default="{ row }"
            ><strong>{{ formatVersion(row.version) }}</strong></template
          ></el-table-column
        >
        <el-table-column label="状态" width="105"
          ><template #default="{ row }"><StatusBadge :status="row.status" /></template
        ></el-table-column>
        <el-table-column prop="providerName" label="Provider" min-width="150"
          ><template #default="{ row }">{{
            row.providerName || '未配置'
          }}</template></el-table-column
        >
        <el-table-column prop="modelName" label="模型" min-width="140"
          ><template #default="{ row }">{{
            row.modelName || '使用默认模型'
          }}</template></el-table-column
        >
        <el-table-column label="失败策略" width="120"
          ><template #default="{ row }">{{
            failurePolicyLabel(row.failurePolicy)
          }}</template></el-table-column
        >
        <el-table-column label="发布时间" width="175"
          ><template #default="{ row }">{{
            formatDateTime(row.publishedAt)
          }}</template></el-table-column
        >
        <el-table-column label="操作" width="230" fixed="right"
          ><template #default="{ row }"
            ><el-button
              v-if="row.status === 'DRAFT'"
              link
              type="primary"
              @click="openVersionEditor(row)"
              >配置</el-button
            ><el-button
              v-if="row.status === 'DRAFT'"
              link
              type="success"
              @click="publishVersion(row)"
              >发布</el-button
            ><el-button v-else link type="primary" @click="openVersionEditor(row)">查看</el-button
            ><AgentRuntimeBindingButton :version="row" /></template
        ></el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog
      v-model="versionEditorVisible"
      :title="`Agent 版本 ${editingVersion?.version || ''}`"
      width="760px"
    >
      <el-form class="dialog-form" label-position="top">
        <el-alert
          v-if="editingVersion?.status === 'PUBLISHED'"
          title="这是不可变的已发布版本，只能查看。"
          type="info"
          :closable="false"
          show-icon
        />
        <el-form-item label="执行方式" required>
          <el-select
            v-model="versionForm.executionMode"
            :disabled="editingVersion?.status === 'PUBLISHED'"
          >
            <el-option label="模型调用（MODEL_ONLY）" value="MODEL_ONLY" />
            <el-option label="平台 Agent（受控工具循环）" value="PLATFORM_AGENT" />
            <el-option label="远程 Agent（规划中）" value="REMOTE_AGENT" disabled />
          </el-select>
          <div class="form-help">执行方式属于版本语义，发布后不可修改。</div>
        </el-form-item>
        <div class="agent-form-grid">
          <el-form-item label="Provider" required
            ><el-select
              v-model="versionForm.providerId"
              filterable
              placeholder="选择当前租户的 Provider"
              :disabled="editingVersion?.status === 'PUBLISHED'"
              ><el-option
                v-for="provider in enabledProvidersQuery.data.value ?? []"
                :key="provider.id"
                :label="`${provider.name} · ${providerTypeLabel(provider.type)}`"
                :value="provider.id" /></el-select></el-form-item
          ><el-form-item label="模型"
            ><el-input
              v-model="versionForm.modelName"
              :disabled="editingVersion?.status === 'PUBLISHED'"
              placeholder="留空使用 Provider 默认模型"
          /></el-form-item>
        </div>
        <el-form-item v-if="versionForm.executionMode === 'PLATFORM_AGENT'" label="工具集">
          <el-select
            v-model="versionForm.toolCodes"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            :disabled="editingVersion?.status === 'PUBLISHED'"
            :loading="publishedMcpToolsQuery.isFetching.value"
            placeholder="选择平台工具或已发布的只读 MCP 工具"
            @change="
              selectDelegation(toolPolicy, versionForm.toolCodes?.includes(DELEGATE_AGENT) ?? false)
            "
          >
            <el-option
              label="委派子 Agent · 平台内置"
              :value="DELEGATE_AGENT"
              :disabled="toolPolicy.legacy || !!toolPolicy.error || policyScope.delegationBlocked"
            >
              <span class="mcp-tool-option">
                <span>委派子 Agent</span>
                <StatusBadge
                  variant="category"
                  status="READ_ONLY"
                  label="LangGraph v2"
                  tone="success"
                />
              </span>
            </el-option>
            <el-option label="知识检索 · 平台内置" value="knowledge_search">
              <span class="mcp-tool-option">
                <span>知识检索</span>
                <StatusBadge
                  variant="category"
                  status="READ_ONLY"
                  label="平台内置"
                  tone="success"
                />
              </span>
            </el-option>
            <el-option
              v-for="tool in publishedMcpToolsQuery.data.value || []"
              :key="tool.snapshotId"
              :label="`${tool.name} · ${tool.connectorName}`"
              :value="tool.registryToolCode"
            >
              <span class="mcp-tool-option">
                <span>{{ tool.name }}</span>
                <StatusBadge variant="category" status="READ_ONLY" label="只读" tone="success" />
              </span>
            </el-option>
          </el-select>
          <div class="form-help">
            平台内置只读工具与已审核发布的 MCP 快照均可选择。工具集合会随 Agent
            版本冻结，流程节点只能继续缩小范围。
            <template v-if="toolPolicy.legacy">请先升级旧版工具策略，再配置子 Agent。</template>
            <template v-else-if="policyScope.delegationBlocked"
              >事实清单和预规划暂不支持子 Agent 委派。</template
            >
          </div>
        </el-form-item>
        <el-alert
          v-if="
            versionForm.executionMode === 'PLATFORM_AGENT' &&
            !publishedMcpToolsQuery.data.value?.length
          "
          type="info"
          :closable="false"
          title="暂无已发布 MCP 工具"
          description="当前仍可使用平台内置工具；如需外部工具，请先在工具目录中完成发现和审核发布。"
        />
        <el-form-item
          v-if="
            versionForm.executionMode === 'PLATFORM_AGENT' &&
            versionForm.toolCodes?.includes('knowledge_search')
          "
          label="检索 Profile"
          required
        >
          <el-select
            v-model="versionForm.retrievalProfileVersionId"
            filterable
            clearable
            :disabled="editingVersion?.status === 'PUBLISHED'"
            :loading="retrievalProfilesQuery.isFetching.value"
            placeholder="选择已发布的检索 Profile"
          >
            <el-option
              v-for="profile in retrievalProfilesQuery.data.value?.records || []"
              :key="profile.id"
              :label="`${profile.profileCode} · 第 ${profile.version} 版`"
              :value="profile.id"
            />
          </el-select>
          <div class="form-help">
            Agent 运行时只使用此处冻结的已发布 Profile；模型不能自行扩大知识范围。
          </div>
        </el-form-item>
        <el-alert
          v-if="
            versionForm.executionMode === 'PLATFORM_AGENT' &&
            versionForm.toolCodes?.includes('knowledge_search') &&
            !retrievalProfilesQuery.data.value?.records?.length
          "
          type="warning"
          :closable="false"
          title="暂无已发布检索 Profile"
          description="请先在知识库管理中完成文档摄取、创建并发布 Profile，再绑定 knowledge_search。"
        />
        <ToolPolicyEditor
          v-if="
            versionForm.executionMode === 'PLATFORM_AGENT' || toolPolicy.enabled || toolPolicy.error
          "
          v-model="toolPolicy"
          :definition-id="editingVersion?.definitionId"
          :tools="policyTools"
          :fields="inputOptions"
          :decisions="decisionValues"
          :result-fields="policyScope.resultFields ?? []"
          :checklist="policyScope.checklist"
          :verification="policyScope.verification"
          :issue="policyError"
          :readonly="editingVersion?.status === 'PUBLISHED'"
        />
        <el-form-item label="系统提示词" required
          ><el-input
            v-model="versionForm.systemPrompt"
            type="textarea"
            :rows="8"
            maxlength="20000"
            show-word-limit
            :disabled="editingVersion?.status === 'PUBLISHED'"
            placeholder="定义 Agent 的职责、边界、输入和输出要求"
        /></el-form-item>
        <div class="agent-form-grid">
          <el-form-item label="Agent 运行超时（秒）" required
            ><el-input-number
              v-model="versionForm.timeoutSeconds"
              :min="1"
              :max="3600"
              :disabled="editingVersion?.status === 'PUBLISHED'" /></el-form-item
          ><el-form-item label="Agent 运行失败策略" required
            ><el-select
              v-model="versionForm.failurePolicy"
              :disabled="editingVersion?.status === 'PUBLISHED'"
              ><el-option label="运行失败" value="FAIL_PROCESS" /><el-option
                label="空结果继续"
                value="CONTINUE_EMPTY" /><el-option
                label="转人工处理"
                value="MANUAL_REVIEW" /></el-select
          ></el-form-item>
        </div>
        <el-form-item label="Agent 输入字段">
          <SchemaFieldsEditor
            :fields="inputSchemaFields"
            :readonly="editingVersion?.status === 'PUBLISHED'"
            direction="input"
            @add="addInputSchemaField"
            @remove="removeInputSchemaField"
          />
          <div class="form-help">
            对象或嵌套字段使用点号路径，例如
            customer.name；数组填写字段路径并选择数组元素类型。流程节点通过输入映射提供数据，平台变量不会自动传入。
          </div>
        </el-form-item>
        <el-form-item label="Agent 输出字段">
          <SchemaFieldsEditor
            :fields="outputSchemaFields"
            :readonly="editingVersion?.status === 'PUBLISHED'"
            direction="output"
            @add="addOutputSchemaField"
            @remove="(index) => outputSchemaFields.splice(index, 1)"
          />
          <div class="form-help">
            对象或嵌套字段使用点号路径，例如
            customer.name；数组填写字段路径并选择数组元素类型，保存后仍以 JSON Schema 持久化。
          </div>
        </el-form-item>
        <el-form-item
          v-if="decisionField && decisionField.choices"
          label="决策字段 decision 的可选值"
        >
          <el-select
            v-model="decisionField.choices"
            multiple
            filterable
            allow-create
            default-first-option
            :reserve-keyword="false"
            :disabled="editingVersion?.status === 'PUBLISHED'"
            placeholder="输入决策值后回车，如 NEED_INFORMATION"
          />
          <div class="form-help">保留为空时不限制取值。缺项约束只能引用这里声明的值。</div>
        </el-form-item>
      </el-form>
      <template #footer
        ><el-button @click="versionEditorVisible = false">关闭</el-button
        ><el-button
          v-if="editingVersion?.status === 'DRAFT'"
          type="primary"
          :loading="saveVersionMutation.isPending.value"
          @click="saveVersionMutation.mutate()"
          >保存草稿</el-button
        ></template
      >
    </el-dialog>
  </DirectoryPageShell>
</template>

<style scoped>
.agent-overview {
  --governance-columns: 4;
}
.overview-icon {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  color: var(--color-primary);
  background: var(--color-primary-soft);
}
.overview-icon.tone-purple {
  color: var(--color-agent-accent);
  background: var(--color-agent-accent-soft);
}
.overview-icon.tone-green {
  color: var(--color-success);
  background: var(--color-success-soft);
}
.overview-icon.tone-amber {
  color: var(--color-warning);
  background: var(--color-warning-soft);
}
.agent-name-cell p {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
}
.agent-name-cell small,
.cell-secondary {
  color: var(--color-text-subtle);
  font-size: 11px;
}
.agent-workspace {
  height: clamp(560px, calc(100vh - 280px), 760px);
  min-height: 560px;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.agent-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.agent-tabs :deep(.el-tabs__content) {
  min-height: 0;
  flex: 1;
}
.agent-tabs :deep(.el-tab-pane) {
  height: 100%;
}
.agent-tab-content {
  height: 100%;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--layout-gap);
  padding: 0;
}
.agent-tab-content--runtime {
  grid-template-rows: auto auto minmax(0, 1fr);
}
.runtime-overview {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--section-gap-sm);
}
.runtime-overview__notice,
.runtime-overview__alert {
  grid-column: 1 / -1;
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius-control);
  font-size: 12px;
  color: var(--color-warning);
  background: var(--color-warning-soft);
}
.runtime-overview__alert {
  color: var(--color-danger);
  background: var(--color-danger-soft);
}
.filter-form--agent {
  flex: 1;
  grid-template-columns: minmax(220px, 1fr) minmax(150px, 0.55fr) max-content !important;
  align-items: center;
}
.filter-form--agent > .el-form-item:not(.filter-form__actions) {
  align-items: center;
}
.filter-form--agent > .el-form-item:not(.filter-form__actions) .el-form-item__label {
  min-width: 48px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  line-height: 1.4;
}
.filter-form--agent > .el-form-item:not(.filter-form__actions) .el-form-item__content {
  height: 36px;
  min-height: 36px;
  display: flex;
  align-items: center;
}
.agent-table-panel {
  min-height: 0;
  border: 1px solid var(--color-border-soft);
  border-radius: var(--radius-sm);
  box-shadow: none;
}
.agent-name-cell {
  display: flex;
  align-items: center;
  gap: var(--component-gap);
}
.agent-name-cell > span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  color: var(--color-primary);
  background: var(--color-primary-soft);
  font-weight: 750;
}
.version-status-badge {
  width: 88px;
  min-width: 88px;
}
.agent-table-panel :deep(.agent-status-column .cell) {
  overflow: visible;
  text-overflow: clip;
  white-space: nowrap;
}
.provider-table :deep(td.el-table__cell) {
  height: 66px;
}
.credential-hint {
  display: inline-block;
  padding: 3px 6px;
  border: 1px solid var(--color-border-soft);
  border-radius: 6px;
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
}
.credential-empty {
  color: var(--color-text-subtle);
}
.agent-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
.manual-run-intro {
  display: flex;
  align-items: flex-start;
  gap: var(--component-gap);
  margin-bottom: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border-soft);
  border-radius: 12px;
  color: var(--color-primary);
  background: var(--color-primary-soft);
}
.manual-run-intro p {
  display: grid;
  gap: var(--text-stack-gap);
  margin: 0;
}
.state-transition {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.run-status-summary {
  gap: 8px !important;
}
.state-history-panel {
  margin-top: 12px;
  padding: 16px 12px 8px;
  border: 1px solid var(--color-border-soft);
  border-radius: 12px;
  background: var(--color-surface-muted);
}
.state-history-guide {
  display: flex;
  align-items: center;
  gap: var(--component-gap);
  margin: 0 4px 16px;
  color: var(--color-text-muted);
  font-size: 12px;
}
.state-history-guide strong {
  color: var(--color-text);
  font-size: 13px;
}
.state-history-guide span {
  color: var(--color-text-subtle);
}
.state-history-timeline {
  padding: 4px 8px 0;
}
.state-history-timeline :deep(.el-timeline-item:first-child) {
  padding-top: 4px;
}
.state-history-timeline :deep(.el-timeline-item__content) {
  color: var(--color-text-muted);
}
.manual-run-intro span {
  color: var(--color-text-muted);
  font-size: 12px;
  line-height: 1.55;
}
.form-help {
  margin-top: 6px;
  color: var(--color-text-subtle);
  font-size: 12px;
  line-height: 1.6;
}
.run-detail {
  min-height: 280px;
}
.run-detail-state {
  min-height: 360px;
  display: grid;
  place-items: center;
  padding: 32px;
}
.run-summary-card {
  display: grid;
  grid-template-columns: 1.3fr 0.75fr 1.1fr;
  gap: var(--space-5);
  padding: var(--panel-padding);
  border: 1px solid var(--color-border);
  border-radius: 13px;
  background: var(--color-surface-muted);
}
.run-summary-card > div {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--text-stack-gap);
}
.run-summary-card small,
.run-summary-card__meta,
.el-timeline-item small {
  color: var(--color-text-muted);
  font-size: 12px;
}
.run-summary-card strong,
.run-summary-card__meta {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.run-result-card {
  display: grid;
  gap: 8px;
  margin-top: var(--space-4);
  padding: var(--space-4);
  border: 1px solid var(--color-border-soft);
  border-radius: 13px;
  background: var(--color-surface-muted);
}
.run-diagnostics-card {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(110px, 0.7fr));
  gap: var(--space-4);
  margin-top: 12px;
  padding: 12px 15px;
  border: 1px solid var(--color-border-soft);
  border-radius: 11px;
  background: var(--color-surface-muted);
}
.run-operations-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--color-danger) 22%, var(--color-border-soft));
  border-radius: 11px;
  color: var(--color-text-secondary);
  background: color-mix(in srgb, var(--color-danger-soft) 55%, var(--color-surface));
  font-size: 13px;
}
.run-diagnostics-card > div {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.run-diagnostics-card small {
  color: var(--color-text-muted);
  font-size: 12px;
}
.run-diagnostics-card strong,
.run-diagnostics-card code {
  overflow: hidden;
  color: var(--color-text);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.run-result-card small {
  color: var(--color-text-muted);
  font-weight: 650;
}
.run-result-card pre,
.run-payload-grid pre {
  margin: 0;
  padding: 12px;
  overflow: auto;
  border-radius: 9px;
  color: var(--color-text);
  background: var(--color-code-surface);
  font-family: Consolas, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.run-error-title {
  font-weight: 700;
}
.run-error-detail {
  display: grid;
  gap: 5px;
  line-height: 1.6;
}
.run-error-action {
  color: var(--color-text-muted);
  font-size: 12px;
}
.run-recovery-card {
  display: grid;
  gap: 12px;
  margin-top: 14px;
  padding: 16px;
  border: 1px solid var(--color-warning-border);
  border-radius: 13px;
  background: color-mix(in srgb, var(--color-warning-soft) 60%, var(--color-surface));
}
.run-recovery-card__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.run-recovery-card__heading > div {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.run-recovery-card__heading small,
.run-recovery-card__facts dt {
  color: var(--color-text-muted);
  font-size: 12px;
}
.run-recovery-card__heading strong {
  color: var(--color-text-strong);
  font-size: 14px;
}
.run-recovery-card__reason {
  margin: 0;
  color: var(--color-text);
  font-size: 13px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.run-recovery-card__facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--component-gap);
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--color-warning-border) 70%, transparent);
}
.run-recovery-card__facts > div {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.run-recovery-card__facts dd {
  margin: 0;
  color: var(--color-text);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.run-payload-grid {
  display: grid;
  gap: 12px;
}
.run-payload-grid article {
  display: grid;
  gap: 7px;
}
.run-payload-grid article > strong {
  color: var(--color-text-muted);
  font-size: 12px;
}
.run-detail-tabs {
  margin-top: 18px;
}
.checkpoint-list {
  display: grid;
  gap: 12px;
}
.checkpoint-list article {
  overflow: hidden;
  border: 1px solid var(--color-border-soft);
  border-radius: 11px;
}
.checkpoint-list header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}
.checkpoint-list pre {
  max-height: 260px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  color: var(--color-text);
  background: var(--color-surface);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}
.el-timeline-item p {
  margin: 5px 0;
  color: var(--color-text-muted);
}
.version-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 11px;
  background: var(--color-surface-muted);
}
.version-toolbar p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 12px;
}
@media (max-width: 760px) {
  .agent-form-grid {
    grid-template-columns: 1fr;
  }
  .filter-form--agent {
    grid-template-columns: 1fr !important;
  }
  .version-toolbar {
    align-items: stretch;
    flex-direction: column;
  }
  .run-summary-card {
    grid-template-columns: 1fr;
  }
  .run-diagnostics-card {
    grid-template-columns: 1fr 1fr;
  }
  .run-recovery-card__facts {
    grid-template-columns: 1fr;
  }
}
</style>
