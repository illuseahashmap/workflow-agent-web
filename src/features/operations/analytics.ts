import { apiClient } from '@/api/http'
export type WindowKey = 'WEEK' | 'MONTH' | 'QUARTER'
interface Flow {
  definition: string
  key: string
  name: string | null
  version: number
  started: number
  active: number
  completed: number
  terminated: number
  returned: number
  mean_ms: number | null
}
interface NodeStats {
  definition: string
  node: string
  name: string | null
  reviewed: number
  rejected: number
  mean_ms: number | null
}
export interface AgentStats extends NodeStats {
  code: string
  version: number
  total: number
  retried: number
  succeeded: number
  failed: number
  expired: number
  cancelled: number
  reviewer: string | null
  comparable: number
  agreed: number
}
interface AnalyticsReport {
  flows: Flow[]
  tasks: (NodeStats & { waiting: number })[]
  agents: AgentStats[]
  differences: {
    definition: string
    node: string
    reviewer: string
    instance: string
    run: string
    proposal: string
    action: string
  }[]
}
export const getAnalytics = (window: WindowKey) =>
  apiClient.get<AnalyticsReport>('/workflow/management/audit/analytics', { params: { window } })
export function rate(part: number, total: number) {
  return total ? ((100 * part) / total).toFixed(1) + '%' : '—'
}
export function ratio(part: number, total: number) {
  return total ? rate(part, total) + ' (' + part + '/' + total + ')' : '—'
}
export function duration(ms: number | null) {
  if (ms === null) return '—'
  if (ms < 1000) return ms + ' ms'
  if (ms < 60000) return (ms / 1000).toFixed(1) + ' 秒'
  if (ms < 3600000) return (ms / 60000).toFixed(1) + ' 分'
  return (ms / 3600000).toFixed(1) + ' 小时'
}
