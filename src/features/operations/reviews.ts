import { apiClient } from '@/api/http'
import { APP_PERMISSION as P, APP_ROLE } from '@/features/auth/authorization'

export const reviewAccess = {
  requiredAnyRoles: [APP_ROLE.platformAdministrator],
  requiredAllPermissions: [
    P.agentManage,
    P.agentRunExecute,
    P.agentRunRead,
    P.workflowAuditRead,
    P.instanceRead,
  ],
}
export const reasons = {
  AGENT_ERROR: 'Agent 判断错误',
  MISSING_DATA: '输入信息不足',
  STALE_KNOWLEDGE: '知识过期',
  TOOL_DATA: '工具数据异常',
  NEW_INFO: '后来补充材料',
  NORMAL: '正常分歧',
}
export type Reason = keyof typeof reasons
export type Decision = 'APPROVE' | 'REJECT'
export interface Review {
  run: string
  agent: string
  original: number
  reason: Reason
  fixture: string | null
  expected: Decision | null
  draft: number | null
  mode: string | null
  provider: string | null
  candidate: string | null
  revision: number | null
  provider_revision: number | null
  actual: Decision | 'ERROR' | 'INVALID' | null
}
const path = '/workflow/management/audit/analytics/reviews'
export const listReviews = () => apiClient.get<Review[]>(path)
export const saveReview = (run: string, reason: Reason, fixture?: string) =>
  apiClient.post(path + '/' + run, { reason, fixture })
export const checkReview = ({ run, candidate, provider, revision, provider_revision }: Review) =>
  apiClient.post(
    path + '/' + run + '/check',
    { candidate, provider, revision, provider_revision },
    { timeout: 40000 },
  )
export function outcome(row: Review) {
  if (!row.expected) return '仅归类'
  if (!row.draft) return '尚无草稿'
  if (row.mode !== 'MODEL_ONLY') return '含工具或编排，需隔离验证'
  if (!row.provider) return '供应商不可用'
  if (!row.actual) return '待验证'
  if (row.actual === 'ERROR') return '调用或契约校验失败'
  if (row.actual === 'INVALID') return '决策格式无效'
  return row.expected === row.actual ? '通过' : '不通过'
}
export function summary(rows: Review[], agent: string, candidate: string) {
  const cases = rows.filter((r) => r.agent === agent && r.expected)
  if (!cases.length) return '暂无回归样例。'
  const passed = cases.filter((r) => r.candidate === candidate && outcome(r) === '通过').length
  return (
    '当前草稿回归通过 ' +
    passed +
    '/' +
    cases.length +
    '。' +
    (passed === cases.length ? '' : '建议先到运行分析核对未通过或未验证的样例。')
  )
}
