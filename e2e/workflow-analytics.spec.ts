import { expect, test } from '@playwright/test'

test('运行分析分开统计流程、执行、人工处理和同意建议，并能追到流程实例', async ({ page }) => {
  const user = {
    userId: 'analyst',
    username: 'analyst',
    displayName: '分析员',
    tenantCode: 'alpha',
    roles: [],
    permissions: ['workflow:instance:read', 'workflow:audit:read', 'agent:run:read'],
    tokenType: 'Bearer',
    expiresIn: 3600,
    expiresAt: '2099-01-01T00:00:00Z',
  }
  const run = {
    definition: 'p',
    node: 'inspect',
    name: '采购建议',
    code: 'test',
    version: 1,
    total: 5,
    succeeded: 3,
    failed: 1,
    expired: 0,
    cancelled: 1,
    retried: 1,
    mean_ms: 340,
    reviewed: 2,
    rejected: 1,
    comparable: 2,
    agreed: 1,
  }
  const report = {
    flows: [
      {
        definition: 'p',
        key: 'buy',
        name: '采购',
        version: 1,
        started: 4,
        active: 2,
        completed: 2,
        terminated: 0,
        returned: 1,
        mean_ms: 60000,
      },
    ],
    tasks: [
      {
        definition: 'p',
        node: 'review',
        name: '财务复核',
        waiting: 1,
        reviewed: 2,
        rejected: 1,
        mean_ms: 1200,
      },
    ],
    agents: [
      { ...run, reviewer: null },
      { ...run, total: 3, reviewer: 'review' },
    ],
    differences: [
      {
        definition: 'p',
        node: 'inspect',
        reviewer: 'review',
        run: '19',
        instance: 'p-7',
        proposal: 'APPROVE',
        action: 'TASK_REJECTED',
      },
    ],
  }
  await page.addInitScript(
    (session) => localStorage.setItem('workflow-agent.auth-session', JSON.stringify(session)),
    user,
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      const responses: Record<string, unknown> = {
        '/api/auth/me': user,
        '/api/auth/csrf': 'csrf',
        '/api/auth/tenants': [
          { tenantCode: 'alpha', tenantName: '测试', enabled: true, roles: [] },
        ],
        '/api/workflow/management/audit/analytics':
          searchParams.get('window') === 'WEEK'
            ? report
            : { flows: [], tasks: [], agents: [], differences: [] },
      }
      await route.fulfill({
        json: { code: 'SUCCESS', message: 'success', data: responses[pathname] ?? {} },
      })
    },
  )
  await page.goto('/operations/analytics')
  await expect(page.getByText('25.0% (1/4)')).toBeVisible()
  await expect(page.getByText('查看实例 →')).toHaveCount(0)
  await page.getByText('选择复核节点', { exact: true }).click()
  await page.getByRole('option', { name: /财务复核/ }).click()
  await expect(page.getByText('建议通过 → 人工驳回')).toBeVisible()
  await expect(page.getByText('复核差异')).toHaveCount(0)
  await expect(page.getByText('查看实例 →')).toHaveAttribute('href', '/process-instances/p-7')
  await page.getByRole('button', { name: '近 90 天' }).click()
  await expect(page.getByText(/没有启动的流程/)).toBeVisible()
  await expect(page.getByText('查看实例 →')).toHaveCount(0)
})
