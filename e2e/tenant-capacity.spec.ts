import { expect, test, type Page } from '@playwright/test'

async function setup(page: Page, admin = true) {
  page.on('console', (message) => {
    if (message.text().includes('Failed to resolve component:')) throw new Error(message.text())
  })
  const user = {
    userId: 'quota-admin',
    username: 'admin',
    displayName: '管理员',
    tenantCode: 'alpha',
    roles: admin ? ['PLATFORM_ADMIN'] : ['TENANT_ADMIN'],
    permissions: ['tenant:manage'],
    tokenType: 'Bearer',
    expiresIn: 3600,
    expiresAt: '2099-01-01T00:00:00Z',
  }
  await page.addInitScript(
    (session) => localStorage.setItem('workflow-agent.auth-session', JSON.stringify(session)),
    user,
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const path = new URL(route.request().url()).pathname
      const data = path.endsWith('/auth/me')
        ? user
        : path.endsWith('/auth/csrf')
          ? 'test-csrf'
          : path.endsWith('/auth/tenants')
            ? [
                {
                  tenantCode: 'alpha',
                  tenantId: 'alpha',
                  tenantName: '租户甲',
                  enabled: true,
                  roles: user.roles,
                },
              ]
            : path.endsWith('/workflow/tenant')
              ? {
                  total: 1,
                  pageNum: 1,
                  pageSize: 20,
                  records: [
                    {
                      id: 1,
                      tenantId: 'alpha',
                      tenantCode: 'alpha',
                      tenantName: '租户甲',
                      enabled: true,
                    },
                  ],
                }
              : []
      await route.fulfill({ json: { code: 'SUCCESS', message: 'success', data } })
    },
  )
}
const initial = {
  revision: 0,
  platform: { outstanding: 1000, active: 16, calls: 32 },
  defaults: { outstanding: 100, active: 4, calls: 8 },
  overrides: { outstanding: null, active: null, calls: null },
  effective: { outstanding: 100, active: 4, calls: 8 },
  usage: { outstanding: 3, active: 1, calls: 2 },
}

test('tenant quota inherits, saves overrides, and restores inheritance', async ({ page }) => {
  await setup(page)
  let saved: unknown
  let current = {
    ...initial,
    overrides: { ...initial.overrides } as {
      outstanding: number | null
      active: number | null
      calls: number | null
    },
  }
  await page.route('**/api/agent-runtime/capacity/tenants/alpha', async (route) => {
    if (route.request().method() === 'PUT') {
      const request = route.request().postDataJSON()
      saved = request
      current = {
        ...current,
        revision: current.revision + 1,
        overrides: request.overrides,
        effective: {
          ...current.effective,
          calls: request.overrides.calls ?? initial.defaults.calls,
        },
      }
    }
    await route.fulfill({ json: { code: 'SUCCESS', data: current } })
  })
  await page.goto('/tenants')
  await page.getByRole('button', { name: '资源配额', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('3 / 100')
  await dialog.getByText('继承平台默认（8）').click()
  await dialog.getByRole('spinbutton', { name: '同时外部调用租户上限' }).fill('3')
  await dialog.getByRole('button', { name: '保存配额' }).click()
  await expect(dialog).toBeHidden()
  expect(saved).toEqual({ revision: 0, overrides: { outstanding: null, active: null, calls: 3 } })
  await page.getByRole('button', { name: '资源配额', exact: true }).click()
  await expect(
    page.getByRole('dialog').getByRole('spinbutton', { name: '同时外部调用租户上限' }),
  ).toHaveValue('3')
  await page.getByRole('dialog').getByText('继承平台默认（8）').click()
  await page.getByRole('dialog').getByRole('button', { name: '保存配额' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(saved).toEqual({
    revision: 1,
    overrides: { outstanding: null, active: null, calls: null },
  })
})

test('platform quota handles stale saves and failed loading without discarding input', async ({
  page,
}) => {
  await setup(page)
  let reads = 0
  await page.route('**/api/agent-runtime/capacity', async (route) => {
    if (route.request().method() === 'PUT') {
      await route.fulfill({
        status: 409,
        json: { code: 'CONFLICT', message: '配额已被其他管理员修改，请刷新后重试' },
      })
    } else if (++reads === 1) {
      await route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: '暂时无法读取' } })
    } else
      await route.fulfill({
        json: { code: 'SUCCESS', data: { ...initial, effective: initial.platform } },
      })
  })
  await page.goto('/tenants')
  await page.getByRole('button', { name: '平台配额', exact: true }).click()
  const dialog = page.getByRole('dialog')
  // Vue Query may automatically retry the initial transient failure.
  await expect(dialog.getByRole('spinbutton', { name: '同时外部调用平台总上限' })).toBeVisible()
  await dialog.getByRole('spinbutton', { name: '同时外部调用平台总上限' }).fill('20')
  await dialog.getByRole('button', { name: '保存配额' }).click()
  await expect(page.getByText('配额已被其他管理员修改，请刷新后重试')).toBeVisible()
  await expect(dialog.getByRole('spinbutton', { name: '同时外部调用平台总上限' })).toHaveValue('20')
})

test('tenant administrators cannot open capacity controls', async ({ page }) => {
  await setup(page, false)
  const calls: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('call-reconciliations')) calls.push(request.url())
  })
  await page.goto('/tenants')
  await expect(page.getByRole('heading', { name: '租户管理中心' })).toBeVisible()
  await expect(page.getByRole('button', { name: '平台配额', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '资源配额', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '外呼对账' })).toHaveCount(0)
  expect(calls).toEqual([])
})

const pending = {
  tenantCode: 'alpha',
  token: '49e61ee2-c9b7-4d5e-92b3-4d9eba6f6c75',
  runId: '9007199254740993',
  rootRunId: '29',
  operationId: 'model:1',
  generation: 1,
  status: 'PENDING',
  state: 'QUARANTINED',
  claimedAt: '2026-12-26T12:00:00Z',
  resourceKey: 'provider:4',
  providerId: '4',
  clientRequestId: '9bbf0785-4fb4-4523-ab36-03beaf4bc568',
  attemptId: '0e4ca510-c172-4d33-94f9-811b8a041a02',
  bodySha256: 'a'.repeat(64),
}
const file = {
  name: 'receipt.json',
  mimeType: 'application/json',
  buffer: Buffer.from([0, 255, 128, 10]),
}
const callPage = '**/api/agent-runtime/call-reconciliations/page?**'
const settleUrl = '**/api/agent-runtime/call-reconciliations/' + pending.token + '/settle'
const callRecords = (records: object[]) => ({
  json: { code: 'SUCCESS', data: { total: records.length, records, pageNum: 1, pageSize: 20 } },
})

test('外呼对账按运行筛选，仅上传文件原始字节，成功后查询核销记录', async ({ page }) => {
  await setup(page)
  const filters: URLSearchParams[] = []
  let uploaded = false
  await page.route(callPage, async (route) => {
    filters.push(new URL(route.request().url()).searchParams)
    const settled = {
      ...pending,
      status: 'SETTLED',
      state: 'RELEASED',
      evidenceId: 'evidence-B',
      keyId: 'gateway-1',
      operatorId: 'quota-admin',
      inputTokens: 0,
      outputTokens: null,
      outcome: 'COMPLETED',
    }
    await route.fulfill(callRecords([uploaded ? settled : pending]))
  })
  await page.route(settleUrl, async (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers()['x-xsrf-token']).toBe('test-csrf')
    expect(route.request().headers()['content-type']).toBe('application/octet-stream')
    expect(route.request().postDataBuffer()).toEqual(file.buffer)
    uploaded = true
    await route.fulfill({ json: { code: 'SUCCESS', data: { status: 'SETTLED' } } })
  })
  await page.goto('/tenants')
  await page.getByRole('button', { name: '外呼对账' }).click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toContainText('隔离占用')
  const input = drawer.getByPlaceholder('主任务或子任务 ID')
  await input.fill('1.5')
  await expect(drawer.getByRole('button', { name: '查询' })).toBeDisabled()
  await input.fill(pending.runId)
  await drawer.getByRole('combobox', { name: '对账状态' }).press('Enter')
  await page.getByRole('option', { name: '待导入回执' }).click()
  await drawer.getByRole('button', { name: '查询' }).click()
  await expect.poll(() => filters.at(-1)?.get('status')).toBe('PENDING')
  expect(Object.fromEntries(filters.at(-1)!)).toMatchObject({
    pageNum: '1',
    pageSize: '20',
    tenantCode: 'alpha',
    runId: pending.runId,
  })
  await drawer.getByRole('button', { name: '详情' }).click()
  await expect(drawer).toContainText(pending.clientRequestId)
  await expect(drawer).toContainText(pending.bodySha256)
  const picker = drawer.getByLabel('签名回执文件')
  await picker.setInputFiles({ ...file, buffer: Buffer.alloc(8193) })
  await expect(drawer).toContainText('超过 8192 字节')
  await expect(drawer.getByRole('button', { name: '验签并核销' })).toBeDisabled()
  expect(uploaded).toBe(false)
  await picker.setInputFiles(file)
  await drawer.getByRole('button', { name: '验签并核销' }).click()
  await expect(drawer).toContainText('回执已核验')
  await expect(drawer.getByText('已核销', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '详情' }).click()
  await expect(drawer).toContainText('evidence-B')
  await expect(drawer).toContainText('quota-admin')
  await expect(drawer).toContainText('输入 Token0')
  await expect(drawer).toContainText('输出 Token未知')
  await expect(picker).toHaveCount(0)
})

test('回执无效不泄漏文件，冲突后刷新并禁止重新核销', async ({ page }) => {
  await setup(page)
  let attempts = 0
  await page.route(callPage, async (route) => {
    const record =
      attempts < 2 ? pending : { ...pending, status: 'DISPUTED', disputeReason: 'OUTCOME_CONFLICT' }
    await route.fulfill(callRecords([record]))
  })
  await page.route(settleUrl, async (route) => {
    attempts++
    await route.fulfill({
      status: attempts === 1 ? 400 : 409,
      json: { code: 'INVALID', message: 'DO_NOT_ECHO_RESPONSE' },
    })
  })
  await page.goto('/tenants')
  await page.getByRole('button', { name: '外呼对账' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: '详情' }).click()
  await drawer.getByLabel('签名回执文件').setInputFiles(file)
  const submit = drawer.getByRole('button', { name: '验签并核销' })
  await submit.click()
  await expect(drawer).toContainText('回执未通过校验')
  await expect(page.getByText('DO_NOT_ECHO_RESPONSE')).toHaveCount(0)
  await drawer.getByLabel('签名回执文件').setInputFiles({ ...file, name: 'updated.json' })
  await submit.click()
  await expect(drawer.getByText('证据冲突', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '详情' }).click()
  await expect(drawer).toContainText('OUTCOME_CONFLICT')
  await expect(drawer).toContainText('隔离占用')
  await expect(submit).toHaveCount(0)
})

test('重复核销按幂等返回，切换目标租户后不显示旧记录', async ({ page }) => {
  await setup(page)
  await page.route('**/api/workflow/tenant?**', async (route) => {
    await route.fulfill(
      callRecords(
        ['alpha', 'beta'].map((code, index) => ({
          id: index + 1,
          tenantCode: code,
          tenantId: code,
          tenantName: '租户-' + code,
          enabled: true,
        })),
      ),
    )
  })
  await page.route(callPage, async (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenantCode')
    const legacy = {
      ...pending,
      tenantCode: 'beta',
      status: 'LEGACY',
      operationId: 'legacy:2',
      clientRequestId: null,
    }
    await route.fulfill(callRecords([tenant === 'alpha' ? pending : legacy]))
  })
  await page.route(settleUrl, async (route) => {
    await route.fulfill({ json: { code: 'SUCCESS', data: { status: 'DUPLICATE' } } })
  })
  await page.goto('/tenants')
  const open = (code: string) =>
    page
      .getByRole('row')
      .filter({ hasText: '租户-' + code })
      .getByRole('button', { name: '外呼对账' })
      .click()
  await open('alpha')
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: '详情' }).click()
  await drawer.getByLabel('签名回执文件').setInputFiles(file)
  await drawer.getByRole('button', { name: '验签并核销' }).click()
  await expect(drawer).toContainText('没有重复释放配额')
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await open('beta')
  await expect(drawer).toContainText('旧版未绑定')
  await drawer.getByRole('button', { name: '详情' }).click()
  await expect(drawer).toContainText('legacy:2')
  await expect(drawer).not.toContainText(pending.clientRequestId)
  await expect(drawer.getByLabel('签名回执文件')).toHaveCount(0)
})

test('核销前撤权后清除已选文件并隐藏先前对账记录', async ({ page }) => {
  await setup(page)
  let revoked = false
  const denied = { status: 403, json: { code: 'FORBIDDEN', message: 'PERMISSION_REVOKED' } }
  await page.route(callPage, async (route) => {
    await route.fulfill(revoked ? denied : callRecords([pending]))
  })
  await page.route(settleUrl, async (route) => {
    revoked = true
    await route.fulfill(denied)
  })
  await page.goto('/tenants')
  await page.getByRole('button', { name: '外呼对账' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: '详情' }).click()
  await drawer.getByLabel('签名回执文件').setInputFiles(file)
  await drawer.getByRole('button', { name: '验签并核销' }).click()
  await expect(drawer).toContainText('操作未获授权')
  await expect(drawer).toContainText('无法读取对账记录')
  await expect(drawer).not.toContainText(pending.clientRequestId)
  await expect(drawer).not.toContainText(pending.operationId)
  await expect(drawer.getByLabel('签名回执文件')).toHaveCount(0)
})
