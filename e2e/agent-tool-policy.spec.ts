import { expect, test, type Page } from '@playwright/test'

const user = {
  userId: 'tool-admin',
  username: 'admin',
  displayName: '管理员',
  tenantCode: 'alpha',
  roles: ['TENANT_ADMIN'],
  permissions: ['agent:manage'],
  tokenType: 'Bearer',
  expiresIn: 3600,
  expiresAt: '2099-01-01T00:00:00Z',
}
const longCode = 'mcp:13:' + 'warranty_history_'.repeat(5)
const input = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ticket: {
      type: 'object',
      properties: {
        kind: { type: 'string', maxLength: 128 },
        device: { type: 'string', minLength: 1 },
      },
    },
  },
}
const output = {
  type: 'object',
  required: ['decision'],
  additionalProperties: false,
  properties: { decision: { type: 'string', enum: ['READY_FOR_L2', 'NEED_INFORMATION'] } },
  allOf: [
    {
      if: { properties: { decision: { const: 'READY_FOR_L2' } } },
      else: { required: ['decision'] },
    },
  ],
  'x-graph-memory': { version: 2, inline_characters: 512 },
}
const policy = {
  version: 2,
  common_tools: ['knowledge_search'],
  required_tools: ['knowledge_search'],
  required_first: '',
  selector: '/ticket/kind',
  groups: { 维修: [longCode] },
  missing_guards: [
    { pointers: ['/ticket/device'], unknown_values: ['未知'], allow_only: ['NEED_INFORMATION'] },
  ],
}

async function editVersion(page: Page, status = 'DRAFT', initial: typeof policy | null = policy) {
  const version = {
    id: 3,
    definitionId: 1,
    version: 3,
    status,
    executionMode: 'PLATFORM_AGENT',
    providerId: 1,
    modelName: 'test',
    systemPrompt: '预检',
    timeoutSeconds: 120,
    failurePolicy: 'MANUAL_REVIEW',
    toolCodes: ['knowledge_search', longCode],
    retrievalProfileVersionId: 1,
    inputSchema: JSON.stringify(input),
    outputSchema: JSON.stringify(output),
    toolPolicy: initial,
  }
  await page.addInitScript(
    (session) => localStorage.setItem('workflow-agent.auth-session', JSON.stringify(session)),
    user,
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const path = new URL(route.request().url()).pathname
      const responses: Record<string, unknown> = {
        '/api/auth/me': user,
        '/api/auth/csrf': 'test-csrf',
        '/api/auth/tenants': [
          {
            tenantCode: 'alpha',
            tenantId: 'alpha',
            tenantName: '租户甲',
            enabled: true,
            roles: user.roles,
          },
        ],
        '/api/agents': {
          records: [{ id: 1, code: 'support', name: '客服预检', enabled: true, latestVersion: 3 }],
          total: 1,
        },
        '/api/agents/1/versions': [version],
        '/api/agents/published-versions': {
          records: [
            {
              id: 2,
              definitionId: 1,
              agentName: '递归委派',
              version: 2,
              executionMode: 'PLATFORM_AGENT',
            },
            {
              id: 9,
              definitionId: 2,
              agentName: '维修专家',
              version: 4,
              outputSchema: JSON.stringify(output),
              executionMode: 'PLATFORM_AGENT',
            },
          ],
        },
        '/api/agents/1/versions/3': version,
        '/api/agent-providers/enabled': [{ id: 1, name: '本地模拟' }],
        '/api/knowledge/retrieval-profiles': {
          records: [{ id: 1, profileCode: '演示检索', version: 1 }],
        },
        '/api/mcp/connectors': {
          records: [
            {
              connectorName: '服务中心',
              latestCatalogStatus: 'PUBLISHED',
              latestCatalogVersionId: 9,
            },
          ],
        },
        '/api/mcp/catalog-versions/9/tools': [
          { snapshotId: 12, name: '查询工单', registryToolCode: 'mcp:12:repair' },
        ],
      }
      await route.fulfill({
        json: {
          code: 'SUCCESS',
          message: 'success',
          data: responses[path] ?? { records: [], total: 0 },
        },
      })
    },
  )
  await page.goto('/agents')
  await page.getByRole('button', { name: '版本管理', exact: true }).click()
  await page
    .getByRole('button', { name: status === 'DRAFT' ? '配置' : '查看', exact: true })
    .click()
  const section = page.getByRole('region', { name: '工具策略' })
  await expect(section.getByRole('switch')).toBeChecked({ checked: !!initial })
  return section
}

async function saveDraft(page: Page) {
  const pending = page.waitForRequest(
    (request) => request.url().endsWith('/agents/1/versions/3') && request.method() === 'POST',
  )
  await page.getByRole('button', { name: '保存草稿' }).click()
  const body = (await pending).postDataJSON()
  await expect(page.getByRole('region', { name: '工具策略' })).toBeHidden()
  return body
}

test('启用工具策略后可只选公共工具，不强制前置', async ({ page }) => {
  const section = await editVersion(page, 'DRAFT', null)
  await section.locator('.el-switch').click()
  await expect(section.getByRole('switch')).toBeChecked()
  const body = await saveDraft(page)
  expect(body.toolPolicy).toEqual({
    version: 2,
    common_tools: ['knowledge_search', longCode],
    required_tools: [],
    required_first: '',
    selector: '',
    groups: {},
    missing_guards: [],
  })
  expect(body.clearToolPolicy).toBeUndefined()
})

test('只有主动关闭策略才提交清空标记', async ({ page }) => {
  const section = await editVersion(page)
  await section.locator('.el-switch').click()
  await expect(section.getByText('保存后将移除此版本的工具策略。')).toBeVisible()
  const body = await saveDraft(page)
  expect(body.toolPolicy).toBeNull()
  expect(body.clearToolPolicy).toBe(true)
  expect(JSON.parse(body.outputSchema)).toEqual(output)
})

test('策略表单可编辑，提交时保留高级契约并分离工具策略', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1360, height: 1100 })
  const section = await editVersion(page)
  await expect(section.getByText('NEED_INFORMATION')).toBeVisible()
  await section.getByRole('textbox', { name: '第 1 组分类值' }).fill('返修')
  await section.screenshot({ path: testInfo.outputPath('tool-policy.png') })
  const body = await saveDraft(page)
  expect(body.toolPolicy).toEqual({ ...policy, groups: { 返修: [longCode] } })
  expect(JSON.parse(body.inputSchema)).toEqual(input)
  expect(JSON.parse(body.outputSchema)).toEqual(output)
})

test('新增 MCP 工具绑定失败时保留草稿编辑器，不误报成功', async ({ page }) => {
  const section = await editVersion(page)
  await page.route('**/api/mcp/agent-versions/3/tools/12', (route) =>
    route.fulfill({ json: { code: 'CONFLICT', message: '工具快照已撤销', data: null } }),
  )
  await page.getByRole('combobox', { name: '工具集', exact: true }).press('ArrowDown')
  await page.getByRole('option', { name: /查询工单/ }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page.getByText('工具快照已撤销')).toBeVisible()
  await expect(section).toBeVisible()
})

test('已发布策略只读，窄屏可查看长工具名', async ({ page }, testInfo) => {
  const section = await editVersion(page, 'PUBLISHED')
  await page.setViewportSize({ width: 390, height: 1370 })
  await expect(section.getByRole('switch')).toBeDisabled()
  await expect(section.getByRole('textbox', { name: '第 1 组分类值' })).toBeDisabled()
  await expect(section.getByRole('button')).toHaveCount(0)
  const longLabel = section.getByText(longCode, { exact: true })
  await expect(longLabel).toBeVisible()
  expect(
    await longLabel.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true)
  await section.screenshot({ path: testInfo.outputPath('tool-policy-mobile.png') })
  expect(await section.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  )
})

test('从工具集选择子 Agent，按版本委派并保留其他工具策略', async ({ page }, testInfo) => {
  const section = await editVersion(page)
  await page.getByRole('combobox', { name: '工具集', exact: true }).press('ArrowDown')
  await page.getByRole('option', { name: /委派子 Agent/ }).click()
  await page.keyboard.press('Escape')
  const delegation = section.getByRole('region', { name: '子 Agent 委派' })
  await expect(delegation).toBeVisible()
  await delegation.getByRole('textbox', { name: '专家别名' }).fill('repair')
  await delegation.getByRole('combobox', { name: '已发布版本' }).press('ArrowDown')
  await expect(page.getByRole('option', { name: /递归委派/ })).toHaveCount(0)
  await page.getByRole('option', { name: /维修专家/ }).click()
  await delegation.getByRole('textbox', { name: '专家职责' }).fill('判断维修范围')
  await delegation.getByRole('combobox', { name: '核对主子任务输出字段' }).press('ArrowDown')
  await page.getByRole('option', { name: 'decision · string' }).click()
  await page.keyboard.press('Escape')
  await expect(section.getByRole('alert')).toHaveCount(0)
  await delegation.screenshot({ path: testInfo.outputPath('delegation.png') })
  const body = await saveDraft(page)
  expect(body.toolCodes).toEqual(['knowledge_search', longCode, 'delegate_agent'])
  expect(body.toolPolicy).toEqual({
    ...policy,
    common_tools: ['knowledge_search', 'delegate_agent'],
    required_tools: ['knowledge_search', 'delegate_agent'],
    delegation: {
      max_children: 1,
      timeout_seconds: 60,
      reserve_seconds: 10,
      result_fields: ['decision'],
      experts: [{ alias: 'repair', version_id: 9, description: '判断维修范围' }],
    },
  })
})
