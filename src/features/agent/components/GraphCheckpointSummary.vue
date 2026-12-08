<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'

const props = defineProps<{ checkpoint: Record<string, string | number | boolean | null> }>()
const rows = computed(() => [
  { key: 'generation', label: '执行代次' },
  { key: 'dispatchStatus', label: '派发状态', status: true },
  { key: 'completionStatus', label: '交接状态', status: true },
  {
    key: 'completionReason',
    label: '交接原因',
    status: props.checkpoint.completionReason === 'ACCEPTED',
  },
  { key: 'completedAt', label: '交接时间', time: true },
  { key: 'checkpointId', label: '检查点 ID' },
  { key: 'observedStatus', label: '图执行进度', status: true },
  { key: 'completionFailures', label: '交接失败次数' },
])
</script>

<template>
  <article class="graph-checkpoint">
    <dl>
      <div v-for="row in rows" :key="row.key" class="checkpoint-field">
        <dt>{{ row.label }}</dt>
        <dd>
          <span v-if="checkpoint[row.key] === null || checkpoint[row.key] === undefined">—</span>
          <StatusBadge v-else-if="row.status" :status="String(checkpoint[row.key])" />
          <time v-else-if="row.time" :datetime="String(checkpoint[row.key])">{{
            formatDateTime(String(checkpoint[row.key]))
          }}</time>
          <span v-else :class="{ 'checkpoint-id': row.key === 'checkpointId' }">{{
            checkpoint[row.key]
          }}</span>
        </dd>
      </div>
    </dl>
    <details>
      <summary>查看原始数据</summary>
      <pre>{{ JSON.stringify(checkpoint, null, 2) }}</pre>
    </details>
  </article>
</template>

<style scoped>
.graph-checkpoint {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 20px;
  margin-block: 16px;
  min-width: 0;
  container-type: inline-size;
}
dl {
  display: grid;
  gap: 16px;
  margin: 0;
}
.checkpoint-field {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
dt,
dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  line-height: 1.6;
}
dt {
  color: var(--el-text-color-secondary);
  font-weight: 600;
}
.checkpoint-id {
  font-family: var(--font-mono);
  font-size: 12px;
}
details {
  border-top: 1px solid var(--el-border-color-lighter);
  margin-top: 20px;
  padding-top: 12px;
}
summary {
  color: var(--el-color-primary);
  cursor: pointer;
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 320px;
  overflow: auto;
  font-size: 12px;
}
@container (max-width: 440px) {
  .checkpoint-field {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}
</style>
