<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'

const props = defineProps<{ snapshot: string | null | undefined; delegation?: boolean }>()
function parse(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}
const envelope = computed(() => parse(props.snapshot))
const content = computed(() => {
  const root = envelope.value
  if (props.delegation) return root
  return parse(root && typeof root === 'object' && 'content' in root ? root.content : root)
})
const fields = computed(() =>
  content.value && typeof content.value === 'object' && !Array.isArray(content.value)
    ? Object.entries(content.value)
    : [],
)
const labels: Record<string, string> = {
  model_calls: '累计模型调用',
  tool_calls: '累计工具调用',
  read_calls: '累计回读次数',
  receipt_refs: '已保存回执',
  tool_queue: '待调用工具',
  pending: '当前操作意图',
  waiting: '等待信息',
  candidate_ref: '候选结果引用',
  validation_ref: '校验回执引用',
  route_receipt_ref: '路由回执引用',
  plan_receipt_ref: '规划回执引用',
  plan_revision: '规划版本',
  memory_ref: '摘要引用',
  read_ref: '回读引用',
  memory_enabled: '摘要已启用',
  correction_id: '纠偏标识',
  context_resume: '上下文恢复意图',
  status: '状态',
  delegationStatus: '委派结果',
  operation: '操作编号',
  childRunId: '子任务编号',
  expert: '专家别名',
  content: '内容',
  resultStatus: '结果状态',
  query: '检索问题',
  maxResults: '最多返回条数',
  auxiliaryQueries: '辅助查询',
  reason: '判定原因',
  accepted: '校验结果',
  receiptRef: '回执标识',
  evidence: '检索证据',
  notes: '摘要内容',
  decision: '处理判断',
  summary: '判断依据',
  missingItems: '待补充材料',
  citations: '引用依据',
  customerCommunication: '客户沟通建议',
}
const decisions: Record<string, string> = {
  READY_FOR_L2: '材料齐全，交二线核对',
  NEED_INFORMATION: '需要补充信息',
  REVIEW_SERVICE_SCOPE: '需要人工核实服务范围',
}
function display(value: unknown): string {
  return typeof value === 'string' ? value : (JSON.stringify(value, null, 2) ?? '—')
}
</script>

<template>
  <div class="run-snapshot">
    <dl v-if="fields.length">
      <div v-for="[key, value] in fields" :key="key" class="snapshot-field">
        <dt>{{ delegation && key === 'status' ? '委派结果' : labels[key] || key }}</dt>
        <dd>
          <template v-if="key === 'decision' && typeof value === 'string'">
            <StatusBadge
              :status="value"
              :label="decisions[value] || value"
              :tone="value === 'READY_FOR_L2' ? 'primary' : 'warning'"
            />
            <small v-if="decisions[value]">{{ value }}</small>
          </template>
          <StatusBadge
            v-else-if="
              ['status', 'resultStatus', 'delegationStatus'].includes(key) &&
              typeof value === 'string'
            "
            :status="value"
            :label="
              delegation && key === 'status' && value === 'SUCCEEDED' ? '专家已答复' : undefined
            "
          />
          <StatusBadge
            v-else-if="key === 'accepted' && typeof value === 'boolean'"
            :status="value ? 'ACCEPTED' : 'REJECTED'"
            :label="value ? '校验通过' : '校验未通过'"
          />
          <template v-else-if="Array.isArray(value)">
            <ul v-if="value.length">
              <li v-for="(item, index) in value" :key="index">{{ display(item) }}</li>
            </ul>
            <span v-else>无</span>
          </template>
          <span v-else-if="delegation && key === 'content' && value == null">无</span>
          <span v-else>{{ display(value) }}</span>
        </dd>
      </div>
    </dl>
    <p v-else class="snapshot-text">{{ display(content) || '暂无数据' }}</p>
    <details>
      <summary>查看原始数据</summary>
      <pre>{{ typeof envelope === 'string' ? envelope : JSON.stringify(envelope, null, 2) }}</pre>
    </details>
  </div>
</template>

<style scoped>
.run-snapshot {
  min-width: 0;
  line-height: 1.7;
  container-type: inline-size;
}
dl {
  margin: 0;
  display: grid;
  gap: 16px;
}
.snapshot-field {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 12px;
}
dt {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--el-text-color-secondary);
  font-weight: 600;
}
dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
dd :deep(.status-badge) {
  max-width: 100%;
  min-width: 0;
  height: auto;
  min-height: 24px;
  padding-block: 4px;
}
dd :deep(.el-tag__content) {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
dd small {
  display: block;
  color: var(--el-text-color-secondary);
}
ul {
  margin: 0;
  padding-left: 20px;
}
li + li {
  margin-top: 6px;
}
details {
  margin-top: 18px;
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 10px;
}
summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
pre,
.snapshot-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
pre {
  max-height: 360px;
  overflow: auto;
  font-size: 12px;
}
@container (max-width: 440px) {
  .snapshot-field {
    grid-template-columns: 1fr;
    gap: 4px;
  }
}
</style>
