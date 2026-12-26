import { apiClient } from '@/api/http'
import type { PageQuery, PageResult } from '@/types/api'
import type { StatusPresentation } from '@/utils/status'

export const callStatuses = {
  WAITING_TERMINAL: { label: '等待运行结束', tone: 'info' },
  PENDING: { label: '待导入回执', tone: 'warning' },
  SETTLED: { label: '已核销', tone: 'success' },
  LEGACY: { label: '旧版未绑定', tone: 'info' },
  DISPUTED: { label: '证据冲突', tone: 'danger' },
} satisfies Record<string, StatusPresentation>

export const permitStates = {
  QUARANTINED: { label: '隔离占用', tone: 'warning' },
  RELEASED: { label: '已释放', tone: 'success' },
} satisfies Record<string, StatusPresentation>

export type CallStatus = keyof typeof callStatuses

export interface CallFilter extends PageQuery {
  tenantCode: string
  runId?: string
  status?: CallStatus
}

export interface CallPermit {
  token: string
  tenantCode: string
  runId: string
  rootRunId: string
  operationId: string
  generation: number
  state: keyof typeof permitStates
  status: CallStatus
  claimedAt: string
  resourceKey: string | null
  providerId: string | null
  clientRequestId: string | null
  bodySha256: string | null
  attemptId: string | null
  keyId: string | null
  evidenceId: string | null
  outcome: string | null
  inputTokens: number | null
  outputTokens: number | null
  operatorId: string | null
  recordedAt: string | null
  disputeReason: string | null
}

export function validRunFilter(value: string) {
  const id = value.trim()
  return !id || (/^[1-9]\d{0,18}$/.test(id) && (id.length < 19 || id <= '9223372036854775807'))
}

export function acceptsReceipt(permit: CallPermit, tenant: string) {
  return Boolean(
    tenant &&
    permit.tenantCode === tenant &&
    permit.status === 'PENDING' &&
    permit.state === 'QUARANTINED' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(permit.token),
  )
}

export function receiptSizeError(size: number) {
  if (!size) return '回执文件为空，请重新选择。'
  return size > 8192 ? '回执文件超过 8192 字节，请核对原始文件。' : ''
}

const ROOT = '/agent-runtime/call-reconciliations'

export const reconciliationApi = {
  async page(params: CallFilter, signal: AbortSignal) {
    const page = await apiClient.get<PageResult<CallPermit>>(ROOT + '/page', { params, signal })
    if (page.records.some((row) => row.tenantCode !== params.tenantCode)) {
      throw new Error('返回数据与所选租户不一致，无法展示。')
    }
    return page
  },
  settle(tenant: string, permit: CallPermit, file: File, signal: AbortSignal) {
    if (!acceptsReceipt(permit, tenant) || receiptSizeError(file.size)) {
      throw new Error('当前许可或回执文件不符合核销要求。')
    }
    return apiClient.post<{ status: 'SETTLED' | 'DUPLICATE' }>(
      ROOT + '/' + permit.token + '/settle',
      file,
      { headers: { 'Content-Type': 'application/octet-stream' }, signal },
    )
  },
}
