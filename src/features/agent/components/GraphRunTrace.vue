<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'
import GraphStepDetail from './GraphStepDetail.vue'
import GraphCheckpointSummary from './GraphCheckpointSummary.vue'
import GraphCheckpointHistory from './GraphCheckpointHistory.vue'
import type { AgentRunDetail } from '../types'
import RunSnapshot from './RunSnapshot.vue'
const props = defineProps<{ detail: AgentRunDetail }>()
const trace = computed(() => props.detail.graphTrace!)
const steps = computed(() => [
  ...trace.value.models.map((m) => ({
    ...m,
    type: 'MODEL_CALL',
    tool: m.model,
    detailJson: m.content,
    detailTruncated: m.truncated,
  })),
  ...trace.value.steps,
])
const labels: Record<string, string> = {
  MODEL_CALL: '模型调用',
  ARGUMENTS: '工具意图',
  TOOL_RECEIPT: '工具回执',
  VALIDATION: '结果校验',
  ROUTE: '路由判定',
  PLAN: '规划',
  SUMMARY: '摘要持久化',
  READ_RESULT: '回读结果',
  HISTORY_SEARCH: '运行历史搜索',
  PAGE_READ: '原文分页回读',
  MEMORY_DELIVERY: '上下文投递记录',
  RETURNED: '模型已返回',
  AWAITING_RESPONSE: '尚无持久响应',
  PREPARED: '已记录意图',
  RECEIPT_STORED: '回执已保存',
  ACCEPTED: '校验通过',
  PAUSE: '暂停',
  RESUME: '恢复',
  STOP: '持久停止',
  CANCEL: '取消',
  CORRECTION: '有限纠偏',
  TOOL_FAILURE: '工具失败',
}
function stepKey(row: { type?: unknown; operationId?: unknown }) {
  return `${row.type}:${row.operationId}`
}
function label(value: unknown) {
  return labels[String(value)] || String(value ?? '—')
}
</script>
<template>
  <section class="graph-trace">
    <el-alert title="LangGraph 执行记录" type="info" :closable="false">
      来源：图端治理账本。模型返回不代表业务校验通过；以下操作按类型展示，不代表完整节点时间线。
    </el-alert>
    <el-tabs>
      <el-tab-pane label="输入与输出">
        <h4>输入</h4>
        <RunSnapshot :snapshot="detail.payload.inputSnapshotJson" />
        <h4>输出</h4>
        <RunSnapshot :snapshot="detail.payload.outputSnapshotJson" />
      </el-tab-pane>
      <el-tab-pane :label="`执行尝试 (${detail.attempts.length})`">
        <el-table :data="detail.attempts"
          ><el-table-column prop="attemptNo" label="次数" /><el-table-column
            label="状态"
            min-width="110"
            ><template #default="{ row }"
              ><StatusBadge :status="row.status" /></template></el-table-column
          ><el-table-column prop="errorCode" label="错误"
        /></el-table>
      </el-tab-pane>
      <el-tab-pane :label="`模型调用 (${trace.models.length})`">
        <p>按逻辑调用列出；“物理发送次数”包含该操作的实际发送，未取得响应时用量显示为空。</p>
        <el-table :data="trace.models" row-key="operationId">
          <el-table-column type="expand"
            ><template #default="{ row }">
              <GraphStepDetail
                :step="{
                  ...row,
                  type: 'MODEL_CALL',
                  detailJson: row.content,
                  detailTruncated: row.truncated,
                }"
              /> </template
          ></el-table-column>
          <el-table-column prop="ordinal" label="序号" width="65" />
          <el-table-column prop="model" label="实际模型" min-width="180" />
          <el-table-column label="状态" min-width="115"
            ><template #default="{ row }"
              ><StatusBadge :status="row.status || 'UNKNOWN'" /></template
          ></el-table-column>
          <el-table-column prop="physicalCalls" label="物理发送次数" width="110" />
          <el-table-column prop="inputTokens" label="输入 Token" width="105" />
          <el-table-column prop="outputTokens" label="输出 Token" width="105" />
          <el-table-column prop="latencyMillis" label="耗时 ms" width="95" />
        </el-table>
      </el-tab-pane>
      <el-tab-pane :label="`执行步骤 (${steps.length})`">
        <p>点击每行左侧箭头查看参数、返回内容或校验依据；相同操作 ID 对应同一次工具调用。</p>
        <el-table :data="steps" :row-key="stepKey">
          <el-table-column type="expand"
            ><template #default="{ row }"><GraphStepDetail :step="row" /></template
          ></el-table-column>
          <el-table-column label="类型" width="110"
            ><template #default="{ row }">{{ label(row.type) }}</template></el-table-column
          >
          <el-table-column prop="tool" label="工具 / 模型" min-width="170" />
          <el-table-column label="状态" min-width="140"
            ><template #default="{ row }"
              ><StatusBadge
                v-if="
                  row.type === 'TOOL_RECEIPT' &&
                  row.tool === 'delegate_agent' &&
                  row.status === 'SUCCEEDED'
                "
                status="RECEIPT_STORED" />
              <StatusBadge v-else :status="row.status || 'UNKNOWN'" /></template
          ></el-table-column>
          <el-table-column prop="operationId" label="稳定操作 ID" min-width="260" />
        </el-table>
      </el-tab-pane>
      <el-tab-pane label="检查点历史" lazy>
        <GraphCheckpointHistory :run-id="detail.run.id" />
        <h4>最近一次平台交接摘要</h4>
        <GraphCheckpointSummary
          v-for="(checkpoint, index) in trace.checkpointSummaries"
          :key="index"
          :checkpoint="checkpoint"
        />
      </el-tab-pane>
      <el-tab-pane :label="`状态历史 (${detail.stateHistory.length})`">
        <el-table :data="detail.stateHistory"
          ><el-table-column label="原状态" min-width="110"
            ><template #default="{ row }"
              ><StatusBadge :status="row.oldStatus || 'UNKNOWN'" /></template></el-table-column
          ><el-table-column label="新状态" min-width="110"
            ><template #default="{ row }"
              ><StatusBadge :status="row.newStatus" /></template></el-table-column
          ><el-table-column prop="reasonCode" label="原因" min-width="200" /><el-table-column
            label="时间"
            min-width="175"
            ><template #default="{ row }">{{
              formatDateTime(row.createdAt)
            }}</template></el-table-column
          ></el-table
        >
      </el-tab-pane>
      <el-tab-pane :label="`恢复记录 (${trace.recovery.length})`">
        <el-table :data="trace.recovery"
          ><el-table-column label="动作"
            ><template #default="{ row }">{{ label(row.type) }}</template></el-table-column
          ><el-table-column prop="reason" label="原因" min-width="260" /><el-table-column
            label="时间"
            min-width="175"
            ><template #default="{ row }">{{
              formatDateTime(row.createdAt)
            }}</template></el-table-column
          ></el-table
        >
      </el-tab-pane>
    </el-tabs>
  </section>
</template>
<style scoped>
.graph-trace {
  min-width: 0;
  margin-top: 20px;
}
p {
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
:deep(.el-table__expanded-cell) {
  padding: 16px;
}
</style>
