<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'
import type { AgentRunDetail } from '../types'
import { getAgentErrorPresentation } from '../errorPresentation'
import { isChild } from '../runDelegation'

const props = defineProps<{ detail: AgentRunDetail }>()
defineEmits<{ open: [runId: number] }>()
const childView = computed(() => isChild(props.detail.run))
const children = computed(() =>
  childView.value ? [props.detail.run] : (props.detail.children ?? []),
)
</script>

<template>
  <section v-if="children.length" class="family" aria-label="主子任务">
    <template v-if="childView">
      <header>
        <strong>子任务 · {{ detail.run.delegationExpert }}</strong>
        <el-button
          v-if="detail.run.parentRunId"
          link
          type="primary"
          @click="$emit('open', detail.run.parentRunId)"
        >
          查看主任务 #{{ detail.run.parentRunId }}
        </el-button>
      </header>
      <p>
        子任务共享主任务的输入和执行额度。主任务暂停期间，子任务无法继续执行。如需取消整个任务，请在主任务中操作。
      </p>
    </template>
    <header v-else>
      <strong>子 Agent 委派</strong>
      <span>{{ children.length }} 次</span>
    </header>
    <article
      v-for="(child, index) in children"
      :key="child.id"
      class="child"
      :aria-label="'子任务 #' + child.id"
    >
      <header v-if="!childView">
        <div>
          <strong>{{ child.agentName }} · 版本 {{ child.agentVersion }}</strong>
          <p>
            {{ index === 0 ? '首次委派' : '改派' }} · {{ child.delegationExpert }} ·
            {{ formatDateTime(child.createdAt) }}
          </p>
        </div>
        <el-button type="primary" link @click="$emit('open', child.id)"
          >查看子任务 #{{ child.id }}</el-button
        >
      </header>
      <dl>
        <div>
          <dt>子任务执行</dt>
          <dd><StatusBadge :status="child.status" /></dd>
        </div>
        <div>
          <dt>委派结果</dt>
          <dd>
            <StatusBadge
              v-if="child.delegationOutcome"
              :status="child.delegationOutcome"
              :label="child.delegationOutcome === 'SUCCEEDED' ? '专家已答复' : undefined"
            />
            <span v-else>未提供</span>
          </dd>
        </div>
        <div>
          <dt>主任务回执</dt>
          <dd>
            <StatusBadge
              v-if="typeof child.delegationReceived === 'boolean'"
              :status="child.delegationReceived ? 'RECEIPT_STORED' : 'RECEIPT_PENDING'"
            />
            <span v-else>未提供</span>
          </dd>
        </div>
      </dl>
      <p v-if="child.deadlineAt">子任务截止时间 {{ formatDateTime(child.deadlineAt) }}</p>
      <p v-if="child.errorCode && !childView">
        {{ getAgentErrorPresentation(child.errorCode)?.title }} · {{ child.errorCode }}
      </p>
    </article>
    <p>
      子任务执行成功仍可能返回“不适用”。保存回执仅表示主任务已记录结果，是否采纳请核对主任务输出。
    </p>
  </section>
</template>

<style scoped>
.family,
.child {
  display: grid;
  min-width: 0;
  gap: var(--space-2);
  overflow-wrap: anywhere;
}
.family {
  margin-bottom: var(--space-4);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 14px;
  color: var(--color-text);
}
header,
dl {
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
header div {
  flex: 1 1 220px;
  min-width: 0;
}
dl div {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}
p,
header span,
dl {
  margin: 0;
  line-height: 1.6;
  color: var(--color-text-muted-strong);
  font-size: 12px;
}
dd {
  margin: 0;
}
</style>
