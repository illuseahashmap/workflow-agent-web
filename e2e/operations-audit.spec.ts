import { expect, test } from '@playwright/test'

test('运行审计可追溯派单决策，并保留原始事件编码查询', async ({ page }) => {
  const user = {
    userId: 'auditor',
    username: 'auditor',
    displayName: '审计员',
    tenantCode: 'alpha',
    roles: ['TENANT_ADMIN'],
    permissions: ['workflow:audit:read'],
    tokenType: 'Bearer',
    expiresIn: 3600,
    expiresAt: '2099-01-01T00:00:00Z',
  }
  const base = {
    tenantCode: 'alpha',
    actorType: 'SYSTEM',
    actorUsername: 'workflow-agent-runtime',
    subject: 'supportReview',
    processDefinitionKey: 'support',
    processInstanceId: 'case-7',
    traceId: 'trace-7',
    occurredAt: '2026-11-24T08:10:12Z',
  }
  const records = [
    {
      ...base,
      id: 3,
      eventType: 'ASSIGNMENT_RULE_MATCHED',
      nextState: 'CANDIDATE_GROUP',
      taskId: null,
      reason: '{"ruleId":123,"version":2,"priority":100}',
    },
    {
      ...base,
      id: 2,
      eventType: 'ASSIGNMENT_FALLBACK_SELECTED',
      previousState: 'UNASSIGNED',
      nextState: 'AUTO_REJECT',
      taskId: 'task-8',
      reason: null,
    },
    {
      ...base,
      id: 1,
      actorType: 'USER',
      actorUsername: 'alice',
      eventType: 'CUSTOM_REVIEW_EVENT',
      nextState: 'SUCCEEDED',
      reason: 'old text',
    },
  ]
  await page.addInitScript(
    (session) => localStorage.setItem('workflow-agent.auth-session', JSON.stringify(session)),
    user,
  )
  const searches: URLSearchParams[] = []
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      const responses: Record<string, unknown> = {
        '/api/auth/me': user,
        '/api/auth/csrf': 'csrf',
        '/api/auth/tenants': [
          { tenantCode: 'alpha', tenantName: '租户甲', enabled: true, roles: user.roles },
        ],
      }
      if (pathname === '/api/workflow/management/audit/operations') {
        searches.push(searchParams)
        const event = searchParams.get('eventType')
        const rows = records.filter((row) => !event || row.eventType === event)
        responses[pathname] = { records: rows, total: rows.length }
      }
      await route.fulfill({
        json: { code: 'SUCCESS', message: 'success', data: responses[pathname] ?? {} },
      })
    },
  )
  await page.goto('/operations/audit')
  const custom = page.getByText('CUSTOM_REVIEW_EVENT', { exact: true })
  await expect(custom).toBeVisible()
  await page.getByPlaceholder('输入实例 ID').fill('case-7')
  await page.getByPlaceholder('输入 Trace ID').fill('trace-7')
  await page.getByRole('button', { name: '派单规则命中', exact: true }).click()
  await expect(custom).toHaveCount(0)
  await page.getByRole('button', { name: '查看派单规则命中详情' }).click()
  expect(Object.fromEntries(searches.at(-1)!)).toMatchObject({
    eventType: 'ASSIGNMENT_RULE_MATCHED',
    processInstanceId: 'case-7',
    traceId: 'trace-7',
    pageNum: '1',
  })
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText('supportReview')
  await expect(detail).toContainText('规则 ID123')
  await expect(detail).toContainText('流程定义版本2')
  await expect(detail).toContainText('规则优先级100')
  await expect(detail.locator('.status-badge')).toHaveText('候选组')
  await expect(detail).not.toContainText('任务 ID')
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await page.getByRole('button', { name: '派单兜底选择', exact: true }).click()
  await page.getByRole('button', { name: '查看派单兜底选择详情' }).click()
  await expect(detail).toContainText('自动处理指令已入队')
  await expect(detail).toContainText('task-8')
  await expect(detail).toContainText('未记录关联规则')
  await expect(detail.locator('.status-badge')).toHaveText(['未分配', '已选自动驳回'])
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await page.getByPlaceholder('例如 TASK_APPROVED').fill(' CUSTOM_REVIEW_EVENT ')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(custom).toBeVisible()
  await expect(page.getByText('alice')).toBeVisible()
  expect(searches.at(-1)?.get('eventType')).toBe('CUSTOM_REVIEW_EVENT')
  await page.getByRole('button', { name: '重置', exact: true }).click()
  await expect(page.getByRole('button', { name: '查看派单规则命中详情' })).toBeVisible()
  await expect(page.getByPlaceholder('输入实例 ID')).toHaveValue('')
})
