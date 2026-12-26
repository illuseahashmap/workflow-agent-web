import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function mockApi(page: Page) {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const url = new URL(route.request().url())
      let data: unknown = null
      if (url.pathname.endsWith('/auth/me')) {
        data = {
          userId: 'admin-id',
          username: 'admin',
          displayName: '平台管理员',
          tenantCode: 'default',
          roles: ['PLATFORM_ADMIN'],
          permissions: [],
        }
      } else if (url.pathname.endsWith('/auth/csrf')) {
        data = 'e2e-csrf-token'
      } else if (url.pathname.endsWith('/auth/tenants')) {
        data = [
          {
            tenantId: 'default',
            tenantCode: 'default',
            tenantName: '默认租户',
            enabled: true,
            current: true,
            roles: ['PLATFORM_ADMIN'],
          },
        ]
      } else if (url.pathname.endsWith('/definitions/page')) {
        data = {
          total: 1,
          pageNum: 1,
          pageSize: 20,
          records: [
            {
              processDefinitionId: 'expense:2:100',
              processDefinitionKey: 'expense_approval',
              processDefinitionName: '费用审批',
              latestVersion: 2,
              latestDeployTime: '2026-08-01T08:00:00+08:00',
              activeVersion: 2,
              publishStatus: 'published',
              tenantId: 'default',
            },
          ],
        }
      } else if (url.pathname.endsWith('/process/start')) {
        data = {
          processInstanceId: 'instance-200',
          processDefinitionId: 'expense:2:100',
          processDefinitionKey: 'expense_approval',
          businessKey: 'EXP-2026-002',
          activeTasks: [],
        }
      } else if (url.pathname.endsWith('/process/interaction')) {
        data = { fields: [], agentActivityIds: [] }
      } else if (url.pathname.endsWith('/process/participant-requirements')) {
        const payload = route.request().postDataJSON() as {
          variables?: Record<string, unknown>
        }
        data =
          payload.variables?.manualParticipants === 'yes'
            ? [
                {
                  activityId: 'managerApproval',
                  activityName: '主管审批',
                  assignmentType: 'ASSIGNEE',
                  multiple: false,
                  required: true,
                },
              ]
            : [
                {
                  activityId: 'managerApproval',
                  activityName: '主管审批',
                  assignmentType: 'ASSIGNEE',
                  multiple: false,
                  required: false,
                },
              ]
      } else if (url.pathname.endsWith('/task/participant-requirements')) {
        data = [
          {
            activityId: 'hrReview',
            activityName: '人事复核',
            assignmentType: 'CANDIDATE_USERS',
            multiple: true,
            required: true,
          },
        ]
      } else if (url.pathname.endsWith('/task/interaction')) {
        data = { fields: [], agentActivityIds: [] }
      } else if (url.pathname.endsWith('/auth/directory/users')) {
        data = {
          total: 2,
          pageNum: 1,
          pageSize: 10,
          records: [
            { userId: 'admin-id', username: 'admin', displayName: '平台管理员' },
            { userId: 'alice-id', username: 'alice', displayName: '试用用户' },
          ],
        }
      } else if (url.pathname.endsWith('/agent-providers/enabled')) {
        data = [
          {
            id: 31,
            code: 'mock_local',
            name: '本地 Mock',
            type: 'MOCK',
            enabled: true,
            credentialConfigured: false,
          },
        ]
      } else if (url.pathname.endsWith('/agent-providers')) {
        const empty = url.searchParams.get('keyword') === '__empty__'
        data = {
          total: empty ? 0 : 1,
          pageNum: 1,
          pageSize: 20,
          records: empty
            ? []
            : [
                {
                  id: 31,
                  code: 'mock_local',
                  name: '本地 Mock',
                  type: 'MOCK',
                  enabled: true,
                  credentialConfigured: false,
                  createdAt: '2026-08-08T08:00:00+08:00',
                  updatedAt: '2026-08-08T08:00:00+08:00',
                },
              ],
        }
      } else if (url.pathname.endsWith('/agents/published-versions')) {
        data = {
          total: 1,
          pageNum: 1,
          pageSize: 30,
          records: [
            {
              id: 51,
              definitionId: 41,
              agentCode: 'expense_reviewer',
              agentName: '费用审核 Agent',
              version: 1,
              executionMode: 'MODEL_ONLY',
              timeoutSeconds: 120,
              inputSchema: '{"type":"object","properties":{"customer":{"type":"string"}}}',
              outputSchema: '{"type":"object","properties":{"decision":{"type":"string"}}}',
              contractFingerprint: 'test-contract-fingerprint',
            },
          ],
        }
      } else if (url.pathname.endsWith('/agents')) {
        const empty = url.searchParams.get('keyword') === '__empty__'
        data = {
          total: empty ? 0 : 1,
          pageNum: 1,
          pageSize: 20,
          records: empty
            ? []
            : [
                {
                  id: 41,
                  code: 'expense_reviewer',
                  name: '费用审核 Agent',
                  description: '检查费用说明并给出结构化结论',
                  enabled: true,
                  latestVersion: 1,
                  publishedVersion: 1,
                  createdAt: '2026-08-08T08:00:00+08:00',
                  updatedAt: '2026-08-08T08:00:00+08:00',
                },
              ],
        }
      } else if (url.pathname.endsWith('/agent-runs/manual-tests')) {
        data = { runId: 91, status: 'QUEUED' }
      } else if (url.pathname.endsWith('/agent-runs/operations/overview')) {
        data = {
          queued: 1,
          running: 2,
          pauseRequested: 0,
          paused: 1,
          retryWaiting: 0,
          reviewRequired: 1,
          expiredLeases: 0,
          succeededLast24Hours: 8,
          failedLast24Hours: 1,
          timedOutLast24Hours: 0,
          cancelledLast24Hours: 0,
          generatedAt: '2026-08-08T08:00:00+08:00',
        }
      } else if (url.pathname.endsWith('/agent-runs/91')) {
        const run = {
          id: 91,
          agentCode: 'expense_reviewer',
          agentName: '费用审核 Agent',
          agentVersion: 1,
          status: 'SUCCEEDED',
          resultStatus: 'SUCCESS',
          processInstanceId: 'instance-100',
          activityId: 'agentReview',
          deadlineAt: '2026-08-08T08:02:00+08:00',
          startedAt: '2026-08-08T08:00:01+08:00',
          completedAt: '2026-08-08T08:00:03+08:00',
          createdAt: '2026-08-08T08:00:00+08:00',
          updatedAt: '2026-08-08T08:00:03+08:00',
        }
        data = {
          run,
          payload: {
            inputSnapshotJson: '{"input":"审核差旅费用"}',
            outputSnapshotJson: '{"content":"建议通过"}',
          },
          attempts: [
            {
              id: 92,
              attemptNo: 1,
              status: 'SUCCEEDED',
              startedAt: run.startedAt,
              completedAt: run.completedAt,
              createdAt: run.createdAt,
              updatedAt: run.updatedAt,
            },
          ],
          steps: [],
          modelInvocations: [
            {
              id: 94,
              attemptId: 92,
              stepId: 95,
              providerName: '本地 Mock',
              requestedModel: 'mock-model',
              actualModel: 'mock-model',
              status: 'SUCCEEDED',
              inputTokens: 0,
              outputTokens: 0,
              reasoningTokens: 0,
              latencyMillis: 0,
              createdAt: run.createdAt,
              completedAt: run.completedAt,
            },
          ],
          checkpoints: [],
          stateHistory: [
            {
              id: 93,
              attemptId: 92,
              oldStatus: 'RUNNING',
              newStatus: 'SUCCEEDED',
              reasonCode: 'RESULT_ACCEPTED',
              operatorType: 'WORKER',
              operatorId: 'worker-1',
              traceId: 'trace-91',
              createdAt: run.completedAt,
            },
          ],
        }
      } else if (url.pathname.endsWith('/agent-runs')) {
        const empty = url.searchParams.get('keyword') === '__empty__'
        data = {
          total: empty ? 0 : 1,
          pageNum: 1,
          pageSize: 20,
          records: empty
            ? []
            : [
                {
                  id: 91,
                  agentCode: 'expense_reviewer',
                  agentName: '费用审核 Agent',
                  agentVersion: 1,
                  status: 'SUCCEEDED',
                  resultStatus: 'SUCCESS',
                  processInstanceId: 'instance-100',
                  activityId: 'agentReview',
                  deadlineAt: '2026-08-08T08:02:00+08:00',
                  startedAt: '2026-08-08T08:00:01+08:00',
                  completedAt: '2026-08-08T08:00:03+08:00',
                  createdAt: '2026-08-08T08:00:00+08:00',
                  updatedAt: '2026-08-08T08:00:03+08:00',
                },
              ],
        }
      } else if (url.pathname.endsWith('/task/approve')) {
        data = {
          completedTaskId: 'task-200',
          processInstanceId: 'instance-200',
          processEnded: true,
          nextTasks: [],
        }
      } else if (url.pathname.endsWith('/diagram-data')) {
        data = {
          bpmnXml: `<?xml version="1.0" encoding="UTF-8"?>
            <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
              xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
              xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
              xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
              targetNamespace="http://workflow-agent.local">
              <process id="expense_approval" isExecutable="true">
                <startEvent id="start"><outgoing>flow1</outgoing></startEvent>
                <userTask id="managerApproval" name="主管审批">
                  <incoming>flow1</incoming><outgoing>flow2</outgoing>
                </userTask>
                <endEvent id="end"><incoming>flow2</incoming></endEvent>
                <sequenceFlow id="flow1" sourceRef="start" targetRef="managerApproval" />
                <sequenceFlow id="flow2" sourceRef="managerApproval" targetRef="end" />
              </process>
              <bpmndi:BPMNDiagram id="diagram">
                <bpmndi:BPMNPlane id="plane" bpmnElement="expense_approval">
                  <bpmndi:BPMNShape id="start_di" bpmnElement="start">
                    <dc:Bounds x="120" y="120" width="36" height="36" />
                  </bpmndi:BPMNShape>
                  <bpmndi:BPMNShape id="manager_di" bpmnElement="managerApproval">
                    <dc:Bounds x="220" y="98" width="100" height="80" />
                  </bpmndi:BPMNShape>
                  <bpmndi:BPMNShape id="end_di" bpmnElement="end">
                    <dc:Bounds x="380" y="120" width="36" height="36" />
                  </bpmndi:BPMNShape>
                  <bpmndi:BPMNEdge id="flow1_di" bpmnElement="flow1">
                    <di:waypoint x="156" y="138" /><di:waypoint x="220" y="138" />
                  </bpmndi:BPMNEdge>
                  <bpmndi:BPMNEdge id="flow2_di" bpmnElement="flow2">
                    <di:waypoint x="320" y="138" /><di:waypoint x="380" y="138" />
                  </bpmndi:BPMNEdge>
                </bpmndi:BPMNPlane>
              </bpmndi:BPMNDiagram>
            </definitions>`,
          completedActivityIds: ['start'],
          activeActivityIds: ['managerApproval'],
          highlightedFlows: ['flow1'],
          activityDetails: {},
        }
      } else if (url.pathname.endsWith('/instance/detail')) {
        data = {
          instance: {
            processInstanceId: 'instance-200',
            processDefinitionId: 'expense:2:100',
            processDefinitionKey: 'expense_approval',
            processDefinitionName: '费用审批',
            businessKey: 'EXP-2026-002',
            startUserId: 'admin',
            startTime: '2026-08-02T08:00:00+08:00',
            status: 'RUNNING',
            tenantId: 'default',
          },
          tasks: [
            {
              taskId: 'task-200',
              taskDefinitionKey: 'managerApproval',
              taskName: '主管审批',
              assignee: 'admin',
              candidateUsers: [],
              candidateGroups: [],
              status: 'RUNNING',
              startTime: '2026-08-02T08:00:00+08:00',
            },
          ],
          variables: [],
        }
      } else if (url.pathname.endsWith('/instances/page')) {
        data = {
          total: 1,
          pageNum: 1,
          pageSize: 20,
          records: [
            {
              processInstanceId: 'instance-100',
              processDefinitionName: '费用审批',
              businessKey: 'EXP-2026-001',
              startUserId: 'alice',
              startTime: '2026-08-01T08:00:00+08:00',
              status: 'RUNNING',
            },
          ],
        }
      } else if (url.pathname.endsWith('/node-assignment-rule')) {
        data = { total: 0, pageNum: 1, pageSize: 20, records: [] }
      } else if (url.pathname.endsWith('/tenant')) {
        data = {
          total: 1,
          pageNum: 1,
          pageSize: 20,
          records: [
            {
              id: 1,
              tenantId: 'default',
              tenantCode: 'DEFAULT',
              tenantName: '默认租户',
              enabled: true,
            },
          ],
        }
      } else if (url.pathname.endsWith('/definition')) {
        data = {
          processDefinitionId: 'expense:2:100',
          processDefinitionKey: 'expense_approval',
          processDefinitionName: '费用审批',
          version: 2,
          deploymentId: 'deployment-100',
          deployedAt: '2026-08-01T08:00:00+08:00',
          tenantId: 'default',
          active: true,
          bpmnXml: `<?xml version="1.0"?>
            <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
              xmlns:flowable="http://flowable.org/bpmn">
              <process id="expense_approval">
                <startEvent id="start" />
                <userTask id="managerApproval" name="主管审批"
                  flowable:assignee="\${assigneeService.getAssignee(execution)}" />
              </process>
            </definitions>`,
        }
      } else if (url.pathname.endsWith('/definitions')) {
        data = [
          {
            processDefinitionId: 'expense:2:100',
            processDefinitionKey: 'expense_approval',
            processDefinitionName: '费用审批',
            version: 2,
            deploymentId: 'deployment-100',
            deployedAt: '2026-08-01T08:00:00+08:00',
            tenantId: 'default',
            active: true,
            bpmnXml: '<?xml version="1.0"?><definitions />',
          },
        ]
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'SUCCESS', message: 'success', data }),
      })
    },
  )
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => console.error(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      console.error(`console ${message.type()}: ${message.text()}`)
    }
  })
  await page.addInitScript(() => {
    localStorage.setItem(
      'workflow-agent.auth-session',
      JSON.stringify({
        userId: 'admin-id',
        username: 'admin',
        displayName: '平台管理员',
        tenantCode: 'default',
        roles: ['PLATFORM_ADMIN'],
        permissions: [],
        tokenType: 'Bearer',
        accessToken: 'e2e-access-token',
        expiresIn: 3600,
        expiresAt: '2099-01-01T00:00:00Z',
      }),
    )
  })
  await mockApi(page)
})

for (const format of ['XLSX', 'DOCX']) {
  test(`uploads native knowledge bytes and reads only the requested citation: ${format}`, async ({
    page,
  }) => {
    const bytes = Buffer.from([80, 75, 0, 255, 128, 3])
    await page.route('**/api/knowledge/originals', async (route) => {
      expect(route.request().headers()['content-type']).toContain('multipart/form-data; boundary=')
      expect(route.request().postDataBuffer()?.includes(bytes)).toBe(true)
      await route.fulfill({ json: { code: 'SUCCESS', data: { status: 'PARSED', exclusions: [] } } })
    })
    await page.route('**/api/knowledge/citations/preview?**', async (route) => {
      const params = new URL(route.request().url()).searchParams
      expect(params.get('traceId')).toBe('trace-1')
      if (params.get('chunkId') !== 'chunk-1') {
        await route.fulfill({ status: 404, json: { code: 'NOT_FOUND', message: '引用不可用' } })
        return
      }
      await route.fulfill({
        json: {
          code: 'SUCCESS',
          data: {
            format,
            anchor:
              format === 'DOCX'
                ? {
                    part: 'word/document.xml',
                    start: 'body/tbl[1]/tr[4]',
                    end: 'body/tbl[1]/tr[4]',
                  }
                : {
                    part: '审批矩阵',
                    start: 'A9',
                    end: 'D9',
                  },
            excerpt: '必要时提交采购委员会',
          },
        },
      })
    })
    await page.goto('/knowledge')
    await page.getByRole('button', { name: '上传文档' }).click()
    await page.getByPlaceholder('例如 handbook').fill('procurement')
    await page.locator('input[type=file]').setInputFiles({
      name: 'approval.' + format.toLowerCase(),
      mimeType:
        format === 'XLSX'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: bytes,
    })
    await page.getByRole('button', { name: '提交文档' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: '回读引用' }).click()
    await page.getByPlaceholder('knowledge_search 结果中的 traceId').fill('trace-1')
    const locator = page.getByPlaceholder('引用中的 reference.locator')
    await locator.fill('chunk-1')
    await page.getByRole('button', { name: '读取原文' }).click()
    await expect(page.getByText('必要时提交采购委员会')).toBeVisible()
    if (format === 'DOCX')
      await expect(
        page.getByRole('heading', { name: 'DOCX · 正文第 1 个表格 · 第 4 行' }),
      ).toBeVisible()
    await locator.fill('revoked')
    await expect(page.getByText('必要时提交采购委员会')).toBeHidden()
    await page.getByRole('button', { name: '读取原文' }).click()
    await expect(page.getByRole('alert').filter({ hasText: '引用不可用' })).toBeVisible()
  })
}

test('knowledge grant refresh never sends a blank principal', async ({ page }) => {
  const principals: string[] = []
  await page.route('**/api/knowledge/scope-grants?**', async (route) => {
    principals.push(new URL(route.request().url()).searchParams.get('principalId') ?? '')
    await route.fulfill({ json: { code: 'SUCCESS', data: [] } })
  })
  await page.goto('/knowledge')
  await page.getByRole('button', { name: '主体范围授权' }).click()
  const principal = page.getByPlaceholder('例如 admin')
  const refresh = page.getByRole('button', { name: '刷新', exact: true })
  await expect(refresh).toBeDisabled()
  await principal.fill('   ')
  await principal.press('Enter')
  await expect(page.getByRole('button', { name: '查询授权' })).toBeDisabled()
  expect(principals).toEqual([])
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/knowledge/scope-grants?')),
    principal.fill(' admin '),
  ])
  await expect(refresh).toBeEnabled()
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/knowledge/scope-grants?')),
    refresh.click(),
  ])
  await principal.fill('')
  await principal.press('Enter')
  await expect(refresh).toBeDisabled()
  expect(principals.length).toBeGreaterThanOrEqual(2)
  expect(principals.every((value) => value === 'admin')).toBe(true)
})

test('keeps the process definition workspace accessible', async ({ page }) => {
  await page.goto('/process-definitions')
  await expect(page.getByRole('main')).toBeVisible()
  await expect(page.getByRole('heading', { name: '流程定义', exact: true })).toBeVisible()
  await expect(page.locator('.el-select__input[aria-label="发布状态"]')).toHaveCount(1)
  const accessibilityScan = await new AxeBuilder({ page }).analyze()
  expect(accessibilityScan.violations).toEqual([])
})

test('supports a non-overlapping collapsible desktop navigation', async ({ page }) => {
  await page.goto('/process-definitions')
  const shell = page.locator('.app-shell')
  const collapseButton = page.getByRole('button', { name: '收起导航' })
  await expect(collapseButton).toBeVisible()
  await collapseButton.click()
  await expect(shell).toHaveClass(/is-sidebar-collapsed/)
  await expect(page.getByRole('button', { name: '展开导航' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(page.locator('.sidebar .nav-item').first()).toBeVisible()
  await page.getByRole('button', { name: '展开导航' }).click()
  await expect(shell).not.toHaveClass(/is-sidebar-collapsed/)
})

test('manages process definitions from the workspace', async ({ page }) => {
  await page.goto('/process-definitions')
  await expect(page.getByRole('heading', { name: '流程定义', exact: true })).toBeVisible()
  await expect(page.getByText('费用审批')).toBeVisible()
  await expect(page.getByRole('row', { name: /expense_approval/ })).toBeVisible()
  await expect(page.getByRole('button', { name: '新建流程' }).first()).toBeVisible()

  await page.getByRole('button', { name: '发起', exact: true }).click()
  const startDialog = page.getByRole('dialog', { name: '发起流程' })
  await expect(startDialog.getByText(/费用审批.*第 2 版/)).toBeVisible()
  await startDialog.getByLabel('业务标识').fill('EXP-2026-002')
  await startDialog.getByRole('button', { name: '发起流程' }).click()
  await expect(page).toHaveURL(/process-instances\/instance-200/)

  await page.getByRole('tab', { name: '任务 (1)' }).click()
  await page.getByRole('button', { name: '同意' }).click()
  const decisionDialog = page.getByRole('dialog', { name: '同意任务' })
  await expect(decisionDialog.getByText('人事复核')).toBeVisible()
  await decisionDialog.getByRole('button', { name: '选择参与人' }).click()
  const picker = page.getByRole('dialog', { name: '为“人事复核”选择参与人' })
  await picker.getByRole('button', { name: /平台管理员.*admin/ }).click()
  await picker.getByRole('button', { name: '确认选择' }).click()
  const approveRequest = page.waitForRequest(
    (request) => request.url().endsWith('/workflow/task/approve') && request.method() === 'POST',
  )
  await decisionDialog.getByRole('button', { name: '确认同意' }).click()
  const payload = (await approveRequest).postDataJSON()
  expect(payload).toMatchObject({
    taskId: 'task-200',
    currentAssignee: 'admin',
    participantAssignments: [{ activityId: 'hrReview', usernames: ['admin'] }],
  })
  await expect(page.getByText('任务已同意')).toBeVisible()
  await expect(page.locator('.tracking-canvas')).toHaveCount(0)
  await page.getByRole('tab', { name: '流程跟踪' }).click()
  await expect(
    page.locator('.tracking-canvas .djs-element[data-element-id="managerApproval"]'),
  ).toBeVisible()
})

test('creates a plain XML workflow in the BPMN designer', async ({ page }) => {
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '新建流程' }).first().click()
  const dialog = page.getByRole('dialog', { name: '新建流程' })
  await dialog.getByLabel('流程标识').fill('leave_approval')
  await dialog.getByLabel('流程名称').fill('请假审批')
  await dialog.getByRole('button', { name: '创建并设计' }).click()

  await expect(page).toHaveURL(/process-definitions\/designer/)
  await expect(page.locator('.bpmn-canvas .djs-container')).toBeVisible()
  await expect(page.getByLabel('流程名称')).toHaveValue('请假审批')
  await expect(page.getByText('流程概览', { exact: true })).toBeVisible()
  await expect(page.getByText('版本管理', { exact: true })).toBeVisible()
  await expect(page.getByText('元素配置', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '新建流程图' })).toBeVisible()
  await expect(page.getByRole('button', { name: '保存新版本' })).toBeVisible()
  const userTaskPaletteEntry = page.locator('.djs-palette .bpmn-icon-user-task')
  await expect(userTaskPaletteEntry).toHaveAttribute('title', '创建用户任务')
  await userTaskPaletteEntry.click()
  await page.locator('.bpmn-canvas').click({ position: { x: 460, y: 260 } })
  await expect(page.getByText('用户任务', { exact: true })).toBeVisible()
  await expect(page.getByText('flowable:candidateUsers', { exact: true })).toHaveCount(0)
  await expect(page.getByText('${assigneeService.getCandidates(execution)}')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/process-designer-desktop.png', fullPage: true })
})

test('selects participants without exposing Flowable variable names', async ({ page }) => {
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '发起', exact: true }).click()
  const startDialog = page.getByRole('dialog', { name: '发起流程' })
  await startDialog.getByRole('button', { name: '添加变量' }).click()
  await startDialog.getByPlaceholder('例如 amount').fill('manualParticipants')
  await startDialog.getByPlaceholder('输入文本').fill('yes')

  await expect(startDialog.getByText('参与人设置')).toBeVisible()
  await expect(startDialog.getByText('主管审批')).toBeVisible()
  await expect(startDialog.getByText(/_assignee/)).toHaveCount(0)
  await startDialog.getByRole('button', { name: '选择参与人' }).click()

  const picker = page.getByRole('dialog', { name: '为“主管审批”选择参与人' })
  await picker.getByRole('button', { name: /试用用户.*alice/ }).click()
  await picker.getByRole('button', { name: '确认选择' }).click()

  const startRequest = page.waitForRequest(
    (request) => request.url().endsWith('/workflow/process/start') && request.method() === 'POST',
  )
  await startDialog.getByRole('button', { name: /^(确认发起|发起流程)$/ }).click()
  const payload = (await startRequest).postDataJSON()
  expect(payload.participantAssignments).toEqual([
    { activityId: 'managerApproval', usernames: ['alice'] },
  ])
})

test('collects Agent input through the generated workflow contract', async ({ page }) => {
  await page.route('**/api/workflow/process/interaction', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 'SUCCESS',
        message: 'success',
        data: {
          agentActivityIds: ['agentReview'],
          fields: [
            {
              variablePath: 'order.customer.name',
              label: '客户名称',
              description: '请输入本次申请对应的客户名称',
              dataType: 'string',
              required: true,
              agentActivityId: 'agentReview',
              agentActivityName: '智能审核',
              agentInputPath: 'customer.name',
            },
          ],
        },
      }),
    })
  })
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '发起', exact: true }).click()
  const startDialog = page.getByRole('dialog', { name: '发起流程' })
  await expect(startDialog.getByText('Agent 业务输入')).toBeVisible()
  await startDialog.getByLabel('客户名称').fill('示例客户')

  const startRequest = page.waitForRequest(
    (request) => request.url().endsWith('/workflow/process/start') && request.method() === 'POST',
  )
  await startDialog.getByRole('button', { name: /^(确认发起|发起流程)$/ }).click()
  const payload = (await startRequest).postDataJSON()
  expect(payload.variables).toMatchObject({ order: { customer: { name: '示例客户' } } })
})

test('keeps a stable explanation when the Agent contract has no user input', async ({ page }) => {
  await page.route('**/api/workflow/process/interaction', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 'SUCCESS',
        message: 'success',
        data: { agentActivityIds: ['agentReview'], fields: [] },
      }),
    })
  })
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '发起', exact: true }).click()
  const explanation = page.getByText(
    '即将进入的 Agent 节点未声明需要人工填写的业务数据，将按已发布配置运行。',
  )
  await expect(explanation).toBeVisible()
})

test('allows a ruled process to fall back when no participant is specified', async ({ page }) => {
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '发起', exact: true }).click()
  const startDialog = page.getByRole('dialog', { name: '发起流程' })

  await expect(startDialog.getByText('可选指定')).toBeVisible()
  await expect(startDialog.getByText('未指定，将使用派单规则')).toBeVisible()

  const startRequest = page.waitForRequest(
    (request) => request.url().endsWith('/workflow/process/start') && request.method() === 'POST',
  )
  await startDialog.getByRole('button', { name: '确认发起' }).click()
  const payload = (await startRequest).postDataJSON()
  expect(payload.participantAssignments).toEqual([])
})

test('navigates across instance, assignment and tenant domains', async ({ page }) => {
  await page.goto('/process-instances')
  await expect(page.getByText('EXP-2026-001')).toBeVisible()
  await page.getByRole('link', { name: '派单规则' }).click()
  await expect(page.getByRole('button', { name: '新增规则' })).toBeVisible()
  await page.getByRole('link', { name: '租户管理' }).click()
  await expect(page.getByRole('row', { name: /默认租户/ })).toBeVisible()
})

test('manages Agent definitions and inspects the execution ledger', async ({ page }) => {
  await page.goto('/agents')
  await expect(page.getByRole('heading', { level: 1, name: 'Agent 中心' })).toBeVisible()
  const definitionPanel = page.getByLabel('Agent 定义')
  await expect(definitionPanel.getByText('费用审核 Agent')).toBeVisible()
  await expect(definitionPanel.getByRole('row', { name: /费用审核 Agent.*第 1 版/ })).toBeVisible()

  const manualRunRequest = page.waitForRequest((request) =>
    request.url().endsWith('/agent-runs/manual-tests'),
  )
  await definitionPanel.getByRole('button', { name: '测试运行' }).click()
  const manualRunDialog = page.getByRole('dialog', { name: /测试运行.*费用审核 Agent/ })
  await manualRunDialog.getByLabel('测试输入').fill('审核差旅费用')
  await manualRunDialog.getByRole('button', { name: '开始测试' }).click()
  expect((await manualRunRequest).postDataJSON()).toEqual({
    definitionId: 41,
    input: '审核差旅费用',
  })
  const manualRunDrawer = page.getByRole('dialog', { name: '运行详情 #91' })
  await expect(manualRunDrawer.getByText('建议通过').first()).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('tab', { name: 'Provider 配置' }).click()
  await expect(
    page.getByLabel('Provider 配置').getByRole('row', { name: /本地 Mock.*mock_local/ }),
  ).toBeVisible()

  await page.getByRole('tab', { name: '运行记录' }).click()
  const runPanel = page.getByLabel('运行记录')
  const runtimeOverview = runPanel.getByLabel('Agent 运行态势')
  await expect(runtimeOverview.getByText('排队中')).toBeVisible()
  await expect(runtimeOverview.getByText('已暂停')).toBeVisible()
  await expect(runtimeOverview.getByText('等待人工')).toBeVisible()
  await expect(runPanel.getByRole('row', { name: /instance-100/ })).toBeVisible()
  await runPanel.getByRole('button', { name: '详情' }).click()
  const drawer = page.getByRole('dialog', { name: '运行详情 #91' })
  await expect(drawer.getByText('执行尝试 (1)')).toBeVisible()
  await drawer.getByRole('tab', { name: '状态历史 (1)' }).click()
  const stateTransition = drawer.locator('.state-transition')
  await expect(stateTransition.getByTitle('RUNNING')).toHaveText('运行中')
  await expect(stateTransition.getByTitle('SUCCEEDED')).toHaveText('成功')
  await expect(drawer.getByText('Trace ID：trace-91')).toBeVisible()
})

for (const versionStatus of ['DRAFT', 'PUBLISHED']) {
  test(`configures the runtime only for ${versionStatus} versions`, async ({ page }) => {
    await page.route('**/api/agents/41/versions', async (route) => {
      await route.fulfill({
        json: {
          code: 'SUCCESS',
          data: [
            {
              id: 51,
              definitionId: 41,
              version: 1,
              status: versionStatus,
              executionMode: 'PLATFORM_AGENT',
              systemPrompt: 'test',
              timeoutSeconds: 120,
              failurePolicy: 'MANUAL_REVIEW',
              toolCodes: [],
            },
          ],
        },
      })
    })
    await page.route('**/api/agents/versions/51/runtime', async (route) => {
      await route.fulfill({
        json: {
          code: 'SUCCESS',
          data:
            route.request().method() === 'PUT'
              ? route.request().postDataJSON()
              : {
                  backend: 'NATIVE',
                  artifactDigest: null,
                  stateSchemaVersion: 2,
                  maxModelCalls: 6,
                  maxToolCalls: 4,
                },
        },
      })
    })
    await page.goto('/agents')
    await page.getByLabel('Agent 定义').getByRole('button', { name: '版本管理' }).click()
    await page.getByRole('button', { name: '运行引擎', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '版本运行引擎', exact: true })
    await expect(dialog.getByRole('radio', { name: '原生', exact: true })).toBeChecked()
    if (versionStatus === 'PUBLISHED') {
      await expect(dialog.getByRole('radio', { name: 'LangGraph' })).toBeDisabled()
      await expect(dialog.getByRole('button', { name: '保存', exact: true })).toHaveCount(0)
    } else {
      await dialog.getByRole('radio', { name: 'LangGraph' }).press('Space')
      await expect(dialog.getByRole('radio', { name: 'LangGraph' })).toBeChecked()
      await expect(dialog.getByRole('button', { name: '保存', exact: true })).toBeDisabled()
      await dialog.getByLabel('已部署的图版本指纹（SHA-256）').fill('a'.repeat(64))
      const saved = page.waitForRequest(
        (request) =>
          request.url().endsWith('/agents/versions/51/runtime') && request.method() === 'PUT',
      )
      await dialog.getByRole('button', { name: '保存', exact: true }).click()
      expect((await saved).postDataJSON()).toEqual({
        backend: 'LANGGRAPH',
        artifactDigest: 'a'.repeat(64),
        stateSchemaVersion: 2,
        maxModelCalls: 6,
        maxToolCalls: 4,
      })
      await expect(dialog).toBeHidden()
    }
  })
}

test('keeps Agent list pagination anchored when result sets are empty', async ({ page }) => {
  await page.goto('/agents')

  const cases = [
    { tab: 'Agent 定义', emptyTitle: '尚未创建 Agent' },
    { tab: 'Provider 配置', emptyTitle: '尚未配置 Provider' },
    { tab: '运行记录', emptyTitle: '暂无运行记录' },
  ]

  for (const item of cases) {
    await page.getByRole('tab', { name: item.tab }).click()
    const panel = page.getByLabel(item.tab)
    const pagination = panel.locator('.table-pagination')
    const before = await pagination.boundingBox()
    await panel.getByLabel('关键词').fill('__empty__')
    await panel.getByRole('button', { name: '查询' }).click()
    await expect(panel.getByText(item.emptyTitle, { exact: true })).toBeVisible()
    const after = await pagination.boundingBox()

    expect(before).not.toBeNull()
    expect(after).not.toBeNull()
    expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(1)
  }
})

test('queries tenant users when configuring an assignment rule', async ({ page }) => {
  await page.goto('/assignment-rules')
  await page.getByRole('button', { name: '新增规则' }).click()
  const dialog = page.getByRole('dialog', { name: '新增派单规则' })

  await dialog.getByLabel('流程').click()
  await page.getByRole('option', { name: /费用审批/ }).click()
  await dialog.getByLabel('目标版本').click()
  await page.getByRole('option', { name: /第 2 版/ }).click()
  await dialog.getByLabel('任务节点').click()
  await page.getByRole('option', { name: /主管审批/ }).click()

  await dialog.getByRole('button', { name: '查询并选择' }).click()
  const picker = page.getByRole('dialog', { name: '选择处理人' })
  await picker.getByPlaceholder('搜索用户名或显示名称').fill('alice')
  const searchRequest = page.waitForRequest(
    (request) =>
      request.url().includes('/auth/directory/users') &&
      new URL(request.url()).searchParams.get('keyword') === 'alice',
  )
  await picker.getByRole('button', { name: '搜索' }).click()
  await searchRequest
  await picker.getByRole('button', { name: /试用用户.*alice/ }).click()
  await picker.getByRole('button', { name: '确认选择' }).click()
  await expect(dialog.getByText('alice', { exact: true })).toBeVisible()

  const saveRequest = page.waitForRequest((request) =>
    request.url().endsWith('/workflow/node-assignment-rule'),
  )
  await dialog.getByRole('button', { name: '保存' }).click()
  expect((await saveRequest).postDataJSON()).toMatchObject({
    processDefinitionId: 'expense:2:100',
    taskDefinitionKey: 'managerApproval',
    assignmentType: 'ASSIGNEE',
    assignees: ['alice'],
  })
})

test('uses the compact navigation on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '打开导航' }).click()
  const mobileDrawer = page.getByRole('dialog')
  await expect(mobileDrawer.getByRole('link', { name: '流程实例' })).toBeVisible()
  await expect(mobileDrawer.locator('.mobile-tenant-switcher')).toBeVisible()
  await expect(mobileDrawer.getByRole('button', { name: '退出登录' })).toBeVisible()
  await mobileDrawer.getByRole('link', { name: '流程实例' }).click()
  await expect(page.getByRole('heading', { name: '流程实例', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.screenshot({ path: 'test-results/process-instances-mobile.png', fullPage: true })
})

test('keeps designer operations and properties available on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/process-definitions')
  await page.getByRole('button', { name: '新建流程' }).first().click()
  const dialog = page.getByRole('dialog', { name: '新建流程' })
  await dialog.getByLabel('流程标识').fill('mobile_approval')
  await dialog.getByLabel('流程名称').fill('移动审批')
  await dialog.getByRole('button', { name: '创建并设计' }).click()

  await expect(page.getByRole('button', { name: '更多流程图操作' })).toBeVisible()
  await page.getByRole('button', { name: '更多流程图操作' }).click()
  await expect(page.getByRole('menuitem', { name: '导入流程图' })).toBeVisible()
  await expect(page.getByText('流程概览', { exact: true })).toBeVisible()
})

test('retrieval profile expansion defaults off and requires explicit opt-in', async ({ page }) => {
  await page.route('**/api/knowledge/index-versions**', async (route) => {
    await route.fulfill({
      json: {
        code: 'SUCCESS',
        data: [
          { id: 41, sourceCode: 'policy', version: 1, embeddingModel: 'NONE', status: 'ACTIVE' },
        ],
      },
    })
  })
  const policies: string[] = []
  await page.route('**/api/knowledge/retrieval-profiles', async (route) => {
    policies.push(route.request().postDataJSON().queryExpansionPolicy)
    await route.fulfill({ json: { code: 'SUCCESS', data: { id: 1 } } })
  })
  await page.goto('/knowledge')
  for (const policy of ['DISABLED', 'RRF_V1']) {
    await page.getByRole('button', { name: '新增 Profile', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('关闭（单次查询）', { exact: true })).toBeVisible()
    await dialog.getByPlaceholder('例如 employee-search').fill('policy-test')
    await dialog.getByPlaceholder('多个范围用逗号分隔，例如 hr,policy').fill('policy')
    await expect(dialog.getByText('policy · 第 1 版 · NONE', { exact: true })).toBeVisible()
    await dialog
      .locator('.el-form-item')
      .filter({ hasText: '查询扩展' })
      .locator('.el-select__wrapper')
      .click()
    const labels: Record<string, string> = { DISABLED: '关闭（单次查询）', RRF_V1: '主题词扩展' }
    await page.getByRole('option', { name: labels[policy], exact: true }).click()
    await dialog.getByRole('button', { name: '创建草稿', exact: true }).click()
    await expect(dialog).toBeHidden()
  }
  expect(policies).toEqual(['DISABLED', 'RRF_V1'])
})

test('主子任务可双向查看，子任务不能独立重新执行', async ({ page }) => {
  const parent = {
    id: 91,
    agentName: '客服预检',
    agentCode: 'support',
    agentVersion: 1,
    triggerType: 'MANUAL_TEST',
    status: 'RUNNING',
    createdAt: '2026-08-08T08:00:00+08:00',
  }
  const child = {
    ...parent,
    id: 92,
    parentRunId: 91,
    triggerType: 'DELEGATED',
    delegationExpert: 'repair',
    agentName: '维修专家',
    agentCode: 'repair',
    status: 'TIMED_OUT',
    errorCode: 'MODEL_TIMEOUT',
  }
  const paused = {
    ...child,
    id: 93,
    agentName: '保修专家',
    delegationExpert: 'warranty',
    status: 'PAUSED',
    errorCode: undefined,
  }
  for (const run of [parent, child, paused]) {
    await page.route('**/api/agent-runs/' + run.id, (route) =>
      route.fulfill({
        json: {
          code: 'SUCCESS',
          message: 'success',
          data: { run, children: run.id === 91 ? [child, paused] : [], payload: {} },
        },
      }),
    )
  }
  await page.goto('/agents')
  await page.getByRole('tab', { name: '运行记录' }).click()
  await page.getByLabel('运行记录').getByRole('button', { name: '详情' }).click()
  const main = page.getByRole('dialog', { name: '运行详情 #91' })
  const family = main.getByRole('region', { name: '主子任务' })
  await expect(family.getByTitle('TIMED_OUT')).toBeVisible()
  await family.getByRole('button', { name: '查看子任务 #92' }).click()
  const detail = page.getByRole('dialog', { name: '运行详情 #92' })
  await expect(detail.getByText('子任务 · repair')).toBeVisible()
  await expect(detail.getByRole('button', { name: '修复后重新执行' })).toHaveCount(0)
  await detail.getByRole('button', { name: '查看主任务 #91' }).click()
  await expect(family.getByText('维修专家 · 版本 1')).toBeVisible()
  await family.getByRole('button', { name: '查看子任务 #93' }).click()
  const suspended = page.getByRole('dialog', { name: '运行详情 #93' })
  await expect(suspended.getByText(/主任务暂停期间/)).toBeVisible()
  await expect(suspended.getByRole('button', { name: '恢复运行' })).toBeVisible()
  await expect(suspended.getByRole('button', { name: '取消运行' })).toHaveCount(0)
})

test('委派回执不等于业务成功，图终态引导重新发起测试', async ({ page }, testInfo) => {
  const parent = {
    id: 91,
    agentName: '费用审核 Agent',
    agentCode: 'expense_reviewer',
    agentVersion: 1,
    executionBackend: 'LANGGRAPH',
    status: 'FAILED',
    triggerType: 'MANUAL_TEST',
    errorCode: 'GRAPH_DELEGATION_EXHAUSTED',
    createdAt: '2026-08-08T08:00:00+08:00',
  }
  const child = {
    ...parent,
    id: 93,
    agentName: '保修专家',
    agentCode: 'warranty',
    triggerType: 'DELEGATED',
    status: 'SUCCEEDED',
    errorCode: undefined,
    parentRunId: 91,
    delegationExpert: 'warranty',
    delegationOutcome: 'NOT_APPLICABLE',
    delegationReceived: true,
  }
  const receipt = {
    childRunId: 93,
    operation: 'intent:one',
    expert: 'warranty',
    status: 'NOT_APPLICABLE',
    content: null,
  }
  const trace = {
    source: 'LANGGRAPH_GOVERNED_LEDGER',
    models: [],
    checkpointSummaries: [],
    recovery: [],
    steps: [
      {
        type: 'TOOL_RECEIPT',
        operationId: 'intent:one',
        tool: 'delegate_agent',
        status: 'SUCCEEDED',
        detailJson: JSON.stringify(receipt),
      },
    ],
  }
  await page.route('**/api/agent-runs/91', (route) =>
    route.fulfill({
      json: {
        code: 'SUCCESS',
        message: 'success',
        data: { run: parent, children: [child], payload: {}, graphTrace: trace },
      },
    }),
  )
  await page.goto('/agents')
  await page.getByRole('tab', { name: '运行记录' }).click()
  await page.getByLabel('运行记录').getByRole('button', { name: '详情' }).click()
  const drawer = page.getByRole('dialog', { name: '运行详情 #91' })
  const family = drawer.getByRole('region', { name: '主子任务' })
  await expect(family.getByTitle('SUCCEEDED')).toBeVisible()
  await expect(drawer.getByRole('region', { name: '整组模型预算' })).toHaveCount(0)
  await expect(family.getByTitle('NOT_APPLICABLE')).toBeVisible()
  await expect(family.getByTitle('RECEIPT_STORED')).toBeVisible()
  await family.screenshot({ path: testInfo.outputPath('delegation-handoff.png') })
  await expect(drawer.getByText('委派次数已用完')).toBeVisible()
  await expect(drawer.getByRole('button', { name: '修复后重新执行' })).toHaveCount(0)
  await drawer.getByRole('tab', { name: '执行步骤 (1)' }).click()
  const steps = drawer.getByRole('tabpanel', { name: '执行步骤 (1)' })
  await expect(steps.getByTitle('RECEIPT_STORED')).toBeVisible()
  await expect(steps.getByTitle('SUCCEEDED')).toHaveCount(0)
  await steps.locator('.el-table__expand-icon').click()
  await expect(steps.getByTitle('NOT_APPLICABLE')).toBeVisible()
  await drawer.getByRole('button', { name: '前往 Agent 定义' }).click()
  await expect(page.getByRole('tab', { name: 'Agent 定义' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('整组模型预算按微元保存，必须显式关闭才能改用原生', async ({ page }) => {
  const version = {
    id: 51,
    definitionId: 41,
    version: 1,
    status: 'DRAFT',
    executionMode: 'PLATFORM_AGENT',
    systemPrompt: '预算检查',
    timeoutSeconds: 120,
    failurePolicy: 'MANUAL_REVIEW',
    toolCodes: [],
  }
  let saved: Record<string, unknown> = {
    backend: 'LANGGRAPH',
    artifactDigest: 'b'.repeat(64),
    stateSchemaVersion: 2,
    maxModelCalls: 5,
    maxToolCalls: 2,
  }
  await page.route('**/api/agents/41/versions', (route) =>
    route.fulfill({ json: { code: 'SUCCESS', data: [version] } }),
  )
  await page.route('**/api/agents/versions/51/runtime', async (route) => {
    if (route.request().method() === 'PUT') saved = route.request().postDataJSON()
    await route.fulfill({ json: { code: 'SUCCESS', data: saved } })
  })
  await page.goto('/agents')
  await page.getByLabel('Agent 定义').getByRole('button', { name: '版本管理' }).click()
  const runtime = page.getByRole('button', { name: '运行引擎', exact: true })
  await runtime.click()
  const dialog = page.getByRole('dialog', { name: '版本运行引擎', exact: true })
  const toggle = dialog.getByRole('checkbox', { name: '限制整组 Token 和模型费用' })
  const native = dialog.getByRole('radio', { name: '原生', exact: true })
  const cost = dialog.getByLabel('整组费用上限（元）')
  const save = dialog.getByRole('button', { name: '保存', exact: true })
  await expect(toggle).not.toBeChecked()
  await expect(dialog.getByLabel('整组 Token 上限')).toHaveCount(0)
  await toggle.press('Space')
  await expect(save).toBeDisabled()
  await expect(native).toBeDisabled()
  await dialog.getByLabel('整组 Token 上限').fill('1234567')
  await cost.fill('0.0000001')
  await expect(save).toBeDisabled()
  await cost.fill('0.123456')
  await save.click()
  await expect(dialog).toBeHidden()
  expect(saved.familyBudget).toEqual({ enabled: true, maxTokens: 1234567, maxCostMicros: 123456 })
  await runtime.click()
  await expect(cost).toHaveValue('0.123456')
  await toggle.press('Space')
  await expect(dialog.getByText('保存后将移除此草稿的整组预算限制')).toBeVisible()
  await native.press('Space')
  await save.click()
  await expect(dialog).toBeHidden()
  expect(saved.backend).toBe('NATIVE')
  expect(saved.familyBudget).toEqual({ enabled: false })
})

test('运行详情按主任务展示已结算、预占和计量冲突', async ({ page }, testInfo) => {
  const familyBudget = {
    rootRunId: '9007199254740993',
    currency: 'CNY',
    priceVersion: 'gateway-v2',
    maxTokens: 120000,
    maxCostMicros: 500000,
    usedTokens: 20000,
    usedCostMicros: 100000,
    heldTokens: 35000,
    heldCostMicros: 128001,
    remainingTokens: 0,
    remainingCostMicros: 0,
    pendingCalls: 1,
    blocked: true,
  }
  const graphTrace = {
    source: 'LANGGRAPH_GOVERNED_LEDGER',
    familyBudget,
    models: [],
    steps: [],
    checkpointSummaries: [],
    recovery: [],
  }
  const run = {
    id: 91,
    agentName: '保修专家',
    agentCode: 'warranty',
    agentVersion: 2,
    triggerType: 'DELEGATED',
    parentRunId: 81,
    executionBackend: 'LANGGRAPH',
    delegationExpert: 'warranty',
    status: 'FAILED',
    errorCode: 'GRAPH_FAMILY_USAGE_CONFLICT',
    createdAt: '2026-08-08T08:00:00+08:00',
  }
  await page.route('**/api/agent-runs/91', (route) =>
    route.fulfill({ json: { code: 'SUCCESS', data: { run, graphTrace, payload: {} } } }),
  )
  await page.goto('/agents')
  await page.getByRole('tab', { name: '运行记录' }).click()
  await page.getByLabel('运行记录').getByRole('button', { name: '详情' }).click()
  const dialog = page.getByRole('dialog', { name: '运行详情 #91' })
  const summary = dialog.getByRole('region', { name: '整组模型预算' })
  await expect(summary.getByText(/主任务 #9007199254740993/)).toBeVisible()
  await expect(summary.getByLabel('已阻止后续调用')).toBeVisible()
  await expect(summary.getByRole('row', { name: /预占中.*35,000.*0.128001/ })).toBeVisible()
  await expect(summary.getByRole('row', { name: /已结算.*20,000.*0\.10/ })).toBeVisible()
  await expect(summary.getByRole('row', { name: /剩余额度.*0.*0\.00/ })).toBeVisible()
  await summary.screenshot({ path: testInfo.outputPath('family-ledger.png') })
  await expect(summary.getByText(/1 次调用待核实用量/)).toBeVisible()
  await expect(dialog.getByText('整组模型用量需核查')).toBeVisible()
})

test('已发布版本的整组额度只读并保留一微元精度', async ({ page }, testInfo) => {
  await page.route('**/api/agents/41/versions', (route) =>
    route.fulfill({
      json: {
        code: 'SUCCESS',
        data: [
          {
            id: 51,
            definitionId: 41,
            version: 1,
            status: 'PUBLISHED',
            executionMode: 'PLATFORM_AGENT',
            systemPrompt: 'test',
            timeoutSeconds: 120,
            failurePolicy: 'MANUAL_REVIEW',
            toolCodes: [],
          },
        ],
      },
    }),
  )
  await page.route('**/api/agents/versions/51/runtime', (route) =>
    route.fulfill({
      json: {
        code: 'SUCCESS',
        data: {
          backend: 'LANGGRAPH',
          artifactDigest: 'b'.repeat(64),
          stateSchemaVersion: 2,
          maxModelCalls: 5,
          maxToolCalls: 2,
          familyBudget: { enabled: true, maxTokens: 1000000000000, maxCostMicros: 1 },
        },
      },
    }),
  )
  await page.goto('/agents')
  await page.getByLabel('Agent 定义').getByRole('button', { name: '版本管理' }).click()
  await page.getByRole('button', { name: '运行引擎', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '版本运行引擎', exact: true })
  const toggle = dialog.getByRole('checkbox', { name: '限制整组 Token 和模型费用' })
  await expect(toggle).toBeChecked()
  await expect(toggle).toBeDisabled()
  await expect(dialog.getByLabel('整组 Token 上限')).toHaveValue('1000000000000')
  await expect(dialog.getByLabel('整组 Token 上限')).toBeDisabled()
  await expect(dialog.getByLabel('整组费用上限（元）')).toHaveValue('0.000001')
  await expect(dialog.getByLabel('整组费用上限（元）')).toBeDisabled()
  await dialog
    .getByRole('region', { name: '整组模型预算' })
    .screenshot({ path: testInfo.outputPath('family-read-only.png') })
  await expect(dialog.getByRole('button', { name: '保存', exact: true })).toHaveCount(0)
})
