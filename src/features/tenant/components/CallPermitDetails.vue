<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'
import { callStatuses, permitStates, type CallPermit } from '../callReconciliation'

const props = defineProps<{ record: CallPermit }>()
type Field = [label: string, value: string | number | null]
const descriptions = computed<Field[]>(() => {
  const row = props.record
  return [
    ['主任务 ID', row.rootRunId],
    ['当前运行 ID', row.runId],
    ['操作标识', row.operationId],
    ['执行代次', row.generation],
    ['调用资源', row.resourceKey],
    ['模型供应商 ID', row.providerId],
    ['许可编号', row.token],
    ['领取时间', formatDateTime(row.claimedAt)],
    ['请求关联号', row.clientRequestId],
    ['物理尝试 ID', row.attemptId],
    ['请求正文 SHA-256', row.bodySha256],
  ]
})
const audit = computed<Field[]>(() => {
  const row = props.record
  return [
    ['证据编号', row.evidenceId],
    ['验签密钥编号', row.keyId],
    ['核销操作人 ID', row.operatorId],
    ['记录时间', formatDateTime(row.recordedAt)],
    ['输入 Token', row.inputTokens ?? '未知'],
    ['输出 Token', row.outputTokens ?? '未知'],
  ]
})
</script>

<template>
  <section class="details" aria-label="外呼许可详情">
    <header>
      <strong>调用许可</strong>
      <StatusBadge :status="record.state" v-bind="permitStates[record.state]" />
      <StatusBadge :status="record.status" v-bind="callStatuses[record.status]" />
    </header>
    <el-alert
      v-if="record.status === 'DISPUTED'"
      type="error"
      title="对账证据存在冲突，请人工核查。"
      :description="record.disputeReason || undefined"
      :closable="false"
      show-icon
    />
    <el-alert
      v-else-if="record.status === 'WAITING_TERMINAL'"
      type="info"
      title="待当前任务和主任务都结束后，再刷新并导入回执。"
      :closable="false"
      show-icon
    />
    <el-alert
      v-else-if="record.status === 'LEGACY'"
      type="info"
      title="此许可缺少可信发送绑定，请按原人工对账流程核查。"
      :closable="false"
      show-icon
    />
    <dl>
      <div v-for="[label, value] in descriptions" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ value ?? '—' }}</dd>
      </div>
    </dl>
    <template
      v-if="
        record.recordedAt ||
        record.evidenceId ||
        record.status === 'DISPUTED' ||
        record.status === 'SETTLED'
      "
    >
      <header>
        <strong>对账记录</strong>
        <StatusBadge v-if="record.outcome" :status="record.outcome" />
      </header>
      <dl>
        <div v-for="[label, value] in audit" :key="label">
          <dt>{{ label }}</dt>
          <dd>{{ value ?? '—' }}</dd>
        </div>
      </dl>
    </template>
  </section>
</template>

<style scoped>
.details {
  display: grid;
  gap: var(--space-3);
  font-size: 14px;
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
dl {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  gap: var(--space-3) var(--space-5);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
dl > div:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}
dt {
  color: var(--color-text-muted);
  font-size: 13px;
}
dd {
  margin: var(--space-1) 0 0;
  overflow-wrap: anywhere;
  user-select: text;
}
@media (max-width: 600px) {
  dl {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
