# workflow-agent-web

Workflow management frontend for `workflow-agent-service`.

## Features

- Process definition list, BPMN designer, plain XML import/export, deployment and version publishing
- Process instance list, tracking diagram, task/variable details, termination and task transfer
- Assignment rule CRUD with BPMN task-mode validation and version inheritance
- Tenant CRUD, enable/disable operations and enabled-tenant refresh
- Platform-admin reconciliation of quarantined model requests by tenant and parent or child run
- Responsive workspace, typed API client, unit tests and Playwright workflow tests

## Setting a shared model budget

In **Agent 中心 → Agent 定义 → 版本管理 → 运行引擎**, open a draft, select **LangGraph** and enable **限制整组 Token 和模型费用**. Set both limits before publishing. Existing versions keep their settings. Published limits are read-only.

- Enter 1 to 1,000,000,000,000 whole tokens for combined model input and output.
- Enter 0.000001 to 1,000,000 CNY with up to six decimal places. The API receives integer micro-yuan. External tool fees are excluded.

The root version sets the limits for the whole run, including specialists, retries, reassignment and verification. A specialist uses the root budget and leaves room for one final main-model call. This reserve cannot guarantee completion of every verification step. A version's own limits apply when it starts a root run.

Open **运行记录 → 详情 → 整组模型预算** on the parent or a child to review settled usage, held amounts, remaining credit and the frozen price version. Unknown usage keeps its reservation. Before enabling the feature, configure trusted receipts and deployment-managed pricing on the Java host as described in the service repository's `docs/operations/agent-family-budget.md`.

## Reconciling model calls

Open **租户管理 → 外呼对账** with a platform administrator account. Check the request ID, body digest and resource against the trusted gateway. For a pending attempt, upload the original signed receipt (up to 8192 bytes). The service verifies the signature and records the settlement. This releases only the matching call permit and leaves the workflow result unchanged.

Wait for both runs to finish before uploading. Investigate disputes separately and use the existing two-operator process for legacy calls. The service repository documents the V94 migration, opt-in configuration and file contract in `docs/operations/version-runtime-and-call-reconciliation.md`.

## Stack

- Vue 3 and TypeScript
- Vite and pnpm
- Vue Router, Pinia, and TanStack Vue Query
- Element Plus and Lucide
- bpmn-js
- Vitest and Playwright

## Requirements

- Node.js 24 LTS
- pnpm 11

## Development

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

The development server proxies `/api` to `http://localhost:8080`. `vite.config.ts` reads the process environment directly: set `VITE_API_PROXY_TARGET` in the terminal that starts Vite (PowerShell: `$env:VITE_API_PROXY_TARGET='http://127.0.0.1:8080'`; bash: `export VITE_API_PROXY_TARGET=http://127.0.0.1:8080`). A value in `.env` alone does not change that proxy. See [AGENTS.md](AGENTS.md) and the product root's `docs/AI-BOOTSTRAP.md` for complete environment and database setup.

## Verification

```bash
corepack pnpm lint
corepack pnpm test:unit --run
corepack pnpm build
corepack pnpm exec playwright install chromium
corepack pnpm test:e2e --project=chromium
```

发布前使用完整质量门禁：

```bash
corepack pnpm verify
```

`verify` 会依次执行格式检查、Lint、类型检查、单元测试、生产构建和 Chromium E2E。

## Documentation

- [Frontend architecture governance and roadmap](docs/quality/frontend-governance-and-roadmap.md)

## Security boundary

The browser uses the user access token returned by the authentication API. It never stores a
workflow service-client secret and never generates `X-Workflow-Token`; service authentication
belongs to trusted backend-to-backend integrations only.

Tenant-sensitive server state is cached with the active tenant code in its query key. Switching
tenants therefore creates a separate client-side cache boundary before data is refetched.
