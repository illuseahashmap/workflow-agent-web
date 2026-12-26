import { apiClient } from '@/api/http'
import type { PageResult } from '@/types/api'

export interface WorkflowAuditEvent {
  id: number
  eventType: string
  tenantCode: string
  actorType: string
  actorId: string
  actorUsername: string
  processInstanceId: string | null
  processDefinitionKey: string | null
  taskId: string | null
  subject: string | null
  previousState: string | null
  nextState: string | null
  reason: string | null
  traceId: string | null
  occurredAt: string
}

export interface WorkflowAuditQuery {
  pageNum: number
  pageSize: number
  eventType?: string
  processInstanceId?: string
  traceId?: string
}

export const operationsApi = {
  audit: (params: WorkflowAuditQuery) =>
    apiClient.get<PageResult<WorkflowAuditEvent>>('/workflow/management/audit/operations', {
      params,
    }),
}
