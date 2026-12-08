import { apiClient } from '@/api/http'
import type { PageResult } from '@/types/api'
import type {
  AgentDefinition,
  AgentRuntimeBinding,
  AgentDefinitionCommand,
  AgentManualRunCommand,
  AgentProvider,
  AgentProviderCommand,
  AgentRun,
  AgentRunDetail,
  GraphCheckpointPage,
  AgentRunStatus,
  AgentRuntimeOverview,
  AgentRunSubmission,
  AgentVersion,
  AgentVersionCommand,
  PublishedAgentVersion,
} from './types'

export interface AgentPageQuery {
  pageNum: number
  pageSize: number
  keyword?: string
  enabled?: boolean
}

export interface AgentRunPageQuery {
  pageNum: number
  pageSize: number
  keyword?: string
  status?: AgentRunStatus
}

export const agentApi = {
  runtime: (versionId: number) =>
    apiClient.get<AgentRuntimeBinding>(`/agents/versions/${versionId}/runtime`),
  configureRuntime: (versionId: number, payload: AgentRuntimeBinding) =>
    apiClient.put<AgentRuntimeBinding>(`/agents/versions/${versionId}/runtime`, payload),
  page: (params: AgentPageQuery) =>
    apiClient.get<PageResult<AgentDefinition>>('/agents', { params }),
  create: (payload: AgentDefinitionCommand) => apiClient.post<AgentDefinition>('/agents', payload),
  update: (id: number, payload: AgentDefinitionCommand) =>
    apiClient.post<AgentDefinition>(`/agents/${id}`, payload),
  delete: (id: number) => apiClient.delete<void>(`/agents/${id}`),
  versions: (definitionId: number) =>
    apiClient.get<AgentVersion[]>(`/agents/${definitionId}/versions`),
  createDraft: (definitionId: number) =>
    apiClient.post<AgentVersion>(`/agents/${definitionId}/versions`),
  updateDraft: (definitionId: number, versionId: number, payload: AgentVersionCommand) =>
    apiClient.post<AgentVersion>(`/agents/${definitionId}/versions/${versionId}`, payload),
  publish: (definitionId: number, versionId: number) =>
    apiClient.post<AgentVersion>(`/agents/${definitionId}/versions/${versionId}/publish`),
  publishedVersions: (params: {
    pageNum: number
    pageSize: number
    keyword?: string
    versionId?: number
  }) => apiClient.get<PageResult<PublishedAgentVersion>>('/agents/published-versions', { params }),
  retrievalProfiles: () =>
    apiClient.get<
      PageResult<{
        id: number
        profileCode: string
        version: number
        status: string
        maxResults: number
      }>
    >('/knowledge/retrieval-profiles', {
      params: { pageNum: 1, pageSize: 100, status: 'PUBLISHED' },
    }),
}

export const agentProviderApi = {
  page: (params: AgentPageQuery) =>
    apiClient.get<PageResult<AgentProvider>>('/agent-providers', { params }),
  enabled: () => apiClient.get<AgentProvider[]>('/agent-providers/enabled'),
  create: (payload: AgentProviderCommand) =>
    apiClient.post<AgentProvider>('/agent-providers', payload),
  update: (id: number, payload: AgentProviderCommand) =>
    apiClient.post<AgentProvider>(`/agent-providers/${id}`, payload),
}

export const agentRunApi = {
  graphCheckpoints: (runId: number, before?: string) =>
    apiClient.get<GraphCheckpointPage>(`/agent-runs/${runId}/graph-checkpoints`, {
      params: { limit: 20, ...(before ? { before } : {}) },
    }),
  page: (params: AgentRunPageQuery) =>
    apiClient.get<PageResult<AgentRun>>('/agent-runs', { params }),
  detail: async (runId: number) => {
    const detail = await apiClient.get<AgentRunDetail>(`/agent-runs/${runId}`)
    return {
      ...detail,
      attempts: detail.attempts ?? [],
      steps: detail.steps ?? [],
      modelInvocations: detail.modelInvocations ?? [],
      checkpoints: detail.checkpoints ?? [],
      stateHistory: detail.stateHistory ?? [],
      recoveryDecisions: detail.recoveryDecisions ?? [],
    }
  },
  submitManual: (payload: AgentManualRunCommand) =>
    apiClient.post<AgentRunSubmission>('/agent-runs/manual-tests', payload),
  retry: (runId: number, reason: string, retryWindowSeconds = 120) =>
    apiClient.post<void>(`/agent-runs/${runId}/retry`, { reason, retryWindowSeconds }),
  cancel: (runId: number, reason: string) =>
    apiClient.post<void>(`/agent-runs/${runId}/cancel`, { reason }),
  pause: (runId: number, reason: string) =>
    apiClient.post<void>(`/agent-runs/operations/${runId}/pause`, { reason }),
  resume: (runId: number, reason: string, resumeWindowSeconds = 120) =>
    apiClient.post<void>(`/agent-runs/operations/${runId}/resume`, { reason, resumeWindowSeconds }),
  overview: () => apiClient.get<AgentRuntimeOverview>('/agent-runs/operations/overview'),
}
