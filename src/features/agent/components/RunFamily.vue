<script setup lang="ts">
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'
import type { AgentRunDetail } from '../types'

defineProps<{ detail: AgentRunDetail }>()
defineEmits<{ open: [runId: number] }>()
</script>

<template>
  <section
    v-if="detail.run.parentRunId || detail.children?.length"
    class="family"
    aria-label="主子任务"
  >
    <template v-if="detail.run.parentRunId">
      <header>
        <strong>子任务 · {{ detail.run.delegationExpert }}</strong>
        <el-button link type="primary" @click="$emit('open', detail.run.parentRunId)">
          查看主任务 #{{ detail.run.parentRunId }}
        </el-button>
      </header>
      <p>
        子任务共享主任务的输入和执行额度。主任务暂停期间，子任务无法继续执行。如需取消整个任务，请在主任务中操作。
      </p>
    </template>
    <template v-else>
      <header>
        <strong>子 Agent 委派</strong>
        <span>{{ detail.children?.length }} 次</span>
      </header>
      <div v-for="child in detail.children" :key="child.id" class="child">
        <div>
          <strong>{{ child.agentName }} · 版本 {{ child.agentVersion }}</strong>
          <p>{{ child.delegationExpert }} · {{ formatDateTime(child.createdAt) }}</p>
          <p v-if="child.errorCode">{{ child.errorCode }}</p>
        </div>
        <StatusBadge :status="child.status" />
        <el-button type="primary" link @click="$emit('open', child.id)"
          >查看子任务 #{{ child.id }}</el-button
        >
      </div>
      <p>
        子任务按顺序执行，共享主任务的执行额度。这里显示每次委派的运行状态，最终结论以主任务输出为准。
      </p>
    </template>
  </section>
</template>

<style scoped>
.family {
  display: grid;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 14px;
  color: var(--color-text);
}
header,
.child {
  display: flex;
  gap: var(--space-3);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
}
.child {
  padding-block: var(--space-2);
  border-top: 1px solid var(--color-border-soft);
}
.child div {
  flex: 1 1 220px;
  min-width: 0;
  overflow-wrap: anywhere;
}
p,
header span {
  margin: 0;
  line-height: 1.6;
  color: var(--color-text-muted-strong);
  font-size: 12px;
}
</style>
