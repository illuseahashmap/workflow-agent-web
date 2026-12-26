<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ArrowLeft, RefreshCw, Search } from '@lucide/vue'
import { ElResult } from 'element-plus'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import ListEmptyState from '@/components/ListEmptyState.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import TablePagination from '@/components/TablePagination.vue'
import TableTagCell from '@/components/TableTagCell.vue'
import { useAuthStore } from '@/stores/auth'
import { formatDateTime } from '@/utils/format'
import {
  acceptsReceipt,
  callStatuses,
  permitStates,
  receiptSizeError,
  reconciliationApi,
  validRunFilter,
  type CallFilter,
  type CallStatus,
} from '../callReconciliation'
import type { WorkflowTenant } from '../types'
import CallPermitDetails from './CallPermitDetails.vue'

const props = defineProps<{ tenant: WorkflowTenant }>()
const emit = defineEmits<{ close: [] }>()
const auth = useAuthStore()
const operator = auth.user?.userId
const sessionTenant = auth.user?.tenantCode
const tenantCode = props.tenant.tenantCode
const allowed = computed(() =>
  Boolean(
    operator &&
    auth.user?.userId === operator &&
    sessionTenant === auth.user.tenantCode &&
    auth.user.roles.includes('PLATFORM_ADMIN') &&
    props.tenant.tenantCode === tenantCode,
  ),
)
const client = useQueryClient()
const runId = ref('')
const status = ref<CallStatus>()
const applied = ref<CallFilter>({ tenantCode, pageNum: 1, pageSize: 20 })
const query = useQuery({
  queryKey: computed(() => [
    'platform',
    'call-reconciliations',
    operator,
    sessionTenant,
    applied.value,
  ]),
  queryFn: ({ signal }) => reconciliationApi.page(applied.value, signal),
  enabled: allowed,
  staleTime: 0,
  gcTime: 0,
  retry: false,
  refetchOnWindowFocus: false,
})
const records = computed(
  () =>
    query.data.value?.records.map((row) => ({
      ...row,
      decision: callStatuses[row.status],
      permit: permitStates[row.state],
    })) ?? [],
)
const selectedToken = ref<string>()
const selected = computed(() => records.value.find((row) => row.token === selectedToken.value))
const file = shallowRef<File>()
const uploadError = ref('')
const busy = ref(false)
const upload = new AbortController()
const notice = ref<{ type: 'success' | 'info' | 'warning'; text: string }>()

function search() {
  if (!validRunFilter(runId.value)) return
  notice.value = undefined
  const next = {
    tenantCode,
    runId: runId.value.trim() || undefined,
    status: status.value || undefined,
    pageNum: 1,
    pageSize: applied.value.pageSize,
  }
  if (
    applied.value.pageNum === 1 &&
    applied.value.runId === next.runId &&
    applied.value.status === next.status
  ) {
    void query.refetch()
  } else {
    applied.value = next
  }
}

function changePage(pageNum: number, pageSize: number) {
  notice.value = undefined
  applied.value = { ...applied.value, pageNum, pageSize }
}

function openDetails(token: string) {
  notice.value = undefined
  selectedToken.value = token
}

function back() {
  selectedToken.value = undefined
  file.value = undefined
  uploadError.value = ''
}

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const candidate = input.files?.[0]
  uploadError.value = candidate ? receiptSizeError(candidate.size) : ''
  file.value = uploadError.value ? undefined : candidate
  if (uploadError.value) input.value = ''
}

function refreshAfterWrite() {
  back()
  void client.invalidateQueries({ queryKey: queryKeys.capacities() })
  void query.refetch()
}

async function settle() {
  const row = selected.value
  if (
    !allowed.value ||
    busy.value ||
    query.isFetching.value ||
    !row ||
    !file.value ||
    !acceptsReceipt(row, tenantCode)
  )
    return
  busy.value = true
  uploadError.value = ''
  try {
    const result = await reconciliationApi.settle(tenantCode, row, file.value, upload.signal)
    if (!allowed.value || upload.signal.aborted) return
    if (result.status === 'SETTLED') {
      notice.value = { type: 'success', text: '回执已核验，已释放本次外呼配额。运行结果保持不变。' }
    } else if (result.status === 'DUPLICATE') {
      notice.value = { type: 'info', text: '同一回执已经处理，本次没有重复释放配额。' }
    } else {
      throw new Error('Unexpected settlement response')
    }
    refreshAfterWrite()
  } catch (error) {
    if (!allowed.value || upload.signal.aborted) return
    // Never echo an exception body, payload or file back to the operator.
    const code = error instanceof ApiError ? error.status : undefined
    if (code === 400 || code === 413 || code === 422) {
      uploadError.value = '回执未通过校验，请核对签发来源、请求关联号和原始文件。'
    } else {
      notice.value = {
        type: 'warning',
        text:
          code === 409
            ? '许可状态已变化或证据存在冲突，请核对刷新后的对账记录。'
            : code === 403
              ? '操作未获授权，请确认登录身份和平台管理员权限。'
              : '暂时无法确认核销结果，请先核对最新记录，避免重复提交。',
      }
      refreshAfterWrite()
    }
  } finally {
    busy.value = false
  }
}
onBeforeUnmount(() => upload.abort())
</script>

<template>
  <el-drawer
    v-if="allowed"
    :model-value="true"
    title="外呼对账"
    size="min(960px, 100vw)"
    append-to-body
    :show-close="!busy"
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    @close="emit('close')"
  >
    <div class="call-audit">
      <header>
        <strong>{{ tenant.tenantName }} · {{ tenantCode }}</strong>
        <el-button v-if="selected" :disabled="busy" @click="back"
          ><ArrowLeft :size="15" />返回列表</el-button
        >
        <el-button v-else :loading="query.isFetching.value" @click="query.refetch()"
          ><RefreshCw :size="15" />刷新</el-button
        >
      </header>
      <el-alert
        v-if="notice"
        show-icon
        :title="notice.text"
        :type="notice.type"
        @close="notice = undefined"
      />
      <el-form v-if="!selected" class="filters" label-position="top" @submit.prevent="search">
        <el-form-item
          label="运行 ID"
          :error="validRunFilter(runId) ? '' : '请输入有效的正整数运行 ID'"
        >
          <el-input v-model="runId" clearable placeholder="主任务或子任务 ID" />
        </el-form-item>
        <el-form-item label="对账状态">
          <el-select v-model="status" clearable placeholder="全部状态">
            <el-option
              v-for="(item, code) in callStatuses"
              :key="code"
              :label="item.label"
              :value="code"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary" :disabled="!validRunFilter(runId)">
            <Search :size="15" />查询
          </el-button>
        </el-form-item>
      </el-form>
      <el-result
        v-if="query.isError.value"
        icon="error"
        title="无法读取对账记录"
        sub-title="请检查权限或重新加载。"
      >
        <template #extra><el-button @click="query.refetch()">重试</el-button></template>
      </el-result>
      <template v-else-if="selected">
        <CallPermitDetails :record="selected" />
        <form v-if="acceptsReceipt(selected, tenantCode)" class="receipt" @submit.prevent="settle">
          <strong>导入签名回执</strong>
          <p>
            请核对请求关联号，选择受信服务签发的原始文件，最大 8192
            字节。核销只释放该次外呼配额，不会重跑任务或恢复流程。
          </p>
          <input type="file" aria-label="签名回执文件" :disabled="busy" @change="pickFile" />
          <p v-if="uploadError" role="alert">{{ uploadError }}</p>
          <el-button
            type="primary"
            native-type="submit"
            :loading="busy"
            :disabled="!file || query.isFetching.value"
          >
            验签并核销
          </el-button>
        </form>
      </template>
      <template v-else>
        <el-table
          v-loading="query.isFetching.value"
          :data="records"
          row-key="token"
          max-height="540"
        >
          <el-table-column label="运行 ID" prop="runId" min-width="128" show-overflow-tooltip />
          <el-table-column
            label="操作标识"
            prop="operationId"
            min-width="149"
            show-overflow-tooltip
          />
          <el-table-column label="对账状态" width="132" align="center">
            <template #default="{ row }"
              ><TableTagCell align="center">
                <StatusBadge :status="row.status" v-bind="row.decision" /> </TableTagCell
            ></template>
          </el-table-column>
          <el-table-column label="调用许可" width="112" align="center">
            <template #default="{ row }"
              ><TableTagCell align="center">
                <StatusBadge :status="row.state" v-bind="row.permit" /> </TableTagCell
            ></template>
          </el-table-column>
          <el-table-column label="领取时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.claimedAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="78" fixed="right">
            <template #default="{ row }">
              <el-button
                type="primary"
                link
                :disabled="query.isFetching.value"
                @click="openDetails(row.token)"
                >详情</el-button
              >
            </template>
          </el-table-column>
          <template #empty>
            <ListEmptyState
              title="暂无对账记录"
              description="可更改运行 ID 或对账状态后重新查询。"
            />
          </template>
        </el-table>
        <TablePagination
          v-if="query.data.value"
          :total="query.data.value.total"
          :current-page="applied.pageNum"
          :page-size="applied.pageSize"
          aria-label="外呼对账分页"
          @change="changePage"
        />
      </template>
    </div>
  </el-drawer>
</template>

<style scoped>
.call-audit,
.receipt {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  color: var(--color-text);
  overflow-wrap: anywhere;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
}
.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: var(--space-3);
  align-items: end;
}
.receipt {
  justify-items: start;
  padding: var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--color-surface-muted);
  font-size: 14px;
}
.receipt input {
  max-width: 100%;
}
.receipt p {
  margin: 0;
  line-height: 1.6;
}
.receipt [role='alert'] {
  color: var(--color-danger);
}
@media (max-width: 620px) {
  .filters {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
