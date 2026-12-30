<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Activity, CheckCheck, Timer, Undo2, RefreshCw } from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import MetricCard from '@/components/MetricCard.vue'
import DirectoryPageShell from '@/components/DirectoryPageShell.vue'
import DataTablePanel from '@/components/DataTablePanel.vue'
import { useAuthStore } from '@/stores/auth'
import { duration, getAnalytics, ratio, type WindowKey } from '../analytics'

import DecisionReviews from './DecisionReviews.vue'
import { hasAccess } from '@/features/auth/authorization'
import { reviewAccess } from '../reviews'
const reviews = ref<InstanceType<typeof DecisionReviews>>()
const auth = useAuthStore()
const tenant = computed(() => auth.user?.tenantCode)
const period = ref<WindowKey>('WEEK')
const selected = ref('')
const review = ref('')
const { data, isFetching, isError, refetch } = useQuery({
  queryKey: computed(() => ['workflow-analytics', tenant.value, period.value] as const),
  enabled: computed(() => Boolean(tenant.value)),
  queryFn: ({ queryKey }) => getAnalytics(queryKey[2]),
})
const flow = computed(
  () => data.value?.flows.find((f) => f.definition === selected.value) ?? data.value?.flows[0],
)
const tasks = computed(
  () => data.value?.tasks.filter((t) => t.definition === flow.value?.definition) ?? [],
)
const agents = computed(
  () => data.value?.agents.filter((a) => a.definition === flow.value?.definition) ?? [],
)
const compare = ref(false)
const related = computed(() => data.value?.flows.filter((f) => f.key === flow.value?.key) ?? [])
const scope = computed(
  () =>
    new Map(
      related.value
        .filter((f) => compare.value || f.definition === flow.value?.definition)
        .map((f) => [f.definition, f.version]),
    ),
)
const versions = computed(
  () =>
    data.value?.agents.filter((a) => scope.value.has(a.definition) && a.reviewer === null) ?? [],
)
const reviewers = computed(() =>
  tasks.value.filter((t) => agents.value.some((a) => a.reviewer === t.node)),
)
const results = computed(
  () =>
    data.value?.agents.filter(
      (a) => scope.value.has(a.definition) && a.reviewer === review.value,
    ) ?? [],
)
const differences = computed(
  () =>
    data.value?.differences.filter(
      (d) => d.definition === flow.value?.definition && d.reviewer === review.value,
    ) ?? [],
)
watch(tenant, () => {
  selected.value = ''
  review.value = ''
})
watch(
  () => flow.value?.definition,
  () => {
    compare.value = false
    review.value = ''
  },
)
function refreshAll() {
  refetch()
  reviews.value?.refetch()
}
</script>
<template>
  <DirectoryPageShell class="analytics">
    <PageHeader
      eyebrow="OPERATIONS"
      title="运行分析"
      description="按流程启动时间选取样本，跟踪至当前状态。各流程版本单独统计。"
    >
      <template #actions
        ><el-button :loading="isFetching" @click="refreshAll"
          ><RefreshCw :size="15" />刷新</el-button
        ></template
      >
    </PageHeader>
    <section class="filters">
      <div class="periods">
        <button
          v-for="(label, key) in { WEEK: '近 7 天', MONTH: '近 30 天', QUARTER: '近 90 天' }"
          :key="key"
          :aria-pressed="period === key"
          @click="period = key"
        >
          {{ label }}
        </button>
      </div>
      <el-select
        v-if="flow"
        :model-value="flow.definition"
        filterable
        aria-label="流程及版本"
        @change="selected = $event"
      >
        <el-option
          v-for="f in data?.flows"
          :key="f.definition"
          :value="f.definition"
          :label="
            (f.name || f.key) + ' · ' + f.key + ' / V' + f.version + ' · ' + f.started + ' 个实例'
          "
        />
      </el-select>
    </section>
    <p v-if="isError" role="alert">未能读取分析数据，请核对权限后刷新。</p>
    <p v-else-if="!flow" role="status">
      {{ isFetching ? '正在汇总…' : '所选时间内没有启动的流程，请尝试扩大时间范围。' }}
    </p>
    <template v-else>
      <section class="metric-grid">
        <MetricCard :value="flow.started" label="启动实例"
          ><template #icon><Activity /></template
        ></MetricCard>
        <MetricCard
          :value="flow.completed"
          :label="'正常办结 · 进行中 ' + flow.active + ' · 终止 ' + flow.terminated"
          tone="success"
          ><template #icon><CheckCheck /></template
        ></MetricCard>
        <MetricCard :value="duration(flow.mean_ms)" label="正常办结平均时长"
          ><template #icon><Timer /></template
        ></MetricCard>
        <MetricCard :value="flow.returned" label="曾人工驳回的实例（去重）" tone="warning"
          ><template #icon><Undo2 /></template
        ></MetricCard>
      </section>
      <DataTablePanel
        title="人工节点"
        description="按平均流转时长降序，包含等待时间。驳回率以人工通过和驳回次数为分母，排除自动操作。"
      >
        <el-table :data="tasks" empty-text="没有人工节点">
          <el-table-column label="节点" min-width="170"
            ><template #default="{ row }"
              >{{ row.name || row.node }} <small v-if="row.name">{{ row.node }}</small></template
            ></el-table-column
          >
          <el-table-column prop="waiting" label="待处理" min-width="85" />
          <el-table-column prop="reviewed" label="人工处理" min-width="95" />
          <el-table-column label="驳回率" min-width="144"
            ><template #default="{ row }">{{
              ratio(row.rejected, row.reviewed)
            }}</template></el-table-column
          >
          <el-table-column label="平均流转时长" min-width="130"
            ><template #default="{ row }">{{ duration(row.mean_ms) }}</template></el-table-column
          >
        </el-table>
      </DataTablePanel>
      <label class="compare" v-if="related.length > 1"
        ><input v-model="compare" type="checkbox" />对比同一流程的其他版本（仅下方 Agent
        表格，节点职责变化会影响可比性）</label
      >
      <DataTablePanel
        title="Agent 执行"
        description="按节点和 Agent 版本分组。失败与超时分开统计，均排除取消和未结束任务。执行状态不代表业务判断对错。"
      >
        <el-table :data="versions" empty-text="该流程版本暂无 Agent 执行">
          <el-table-column v-if="compare" label="流程版本" width="92"
            ><template #default="{ row }"
              >V{{ scope.get(row.definition) }}</template
            ></el-table-column
          >
          <el-table-column label="Agent / 节点" min-width="182"
            ><template #default="{ row }"
              >{{ row.name || row.code }} · V{{ row.version }}
              <small>{{ row.node }}</small></template
            ></el-table-column
          >
          <el-table-column prop="total" label="总数" width="70" />
          <el-table-column prop="succeeded" label="成功" width="70" />
          <el-table-column label="失败率" min-width="135"
            ><template #default="{ row }">{{
              ratio(row.failed, row.succeeded + row.failed + row.expired)
            }}</template></el-table-column
          >
          <el-table-column prop="expired" label="超时" width="70" />
          <el-table-column prop="cancelled" label="取消" width="70" />
          <el-table-column label="未结束" width="80"
            ><template #default="{ row }">{{
              row.total - row.failed - row.expired - row.cancelled - row.succeeded
            }}</template></el-table-column
          >
          <el-table-column prop="retried" label="有重试" width="85" />
          <el-table-column label="成功平均耗时（含排队）" min-width="186"
            ><template #default="{ row }">{{ duration(row.mean_ms) }}</template></el-table-column
          >
        </el-table>
      </DataTablePanel>
      <DataTablePanel
        title="Agent 效果评估"
        description="仅观察同次交接中唯一匹配的人工任务。请选择确实在复核 Agent 建议的节点，一致率不代表准确率。"
      >
        <template #actions>
          <el-select
            v-if="reviewers.length"
            v-model="review"
            placeholder="选择复核节点"
            aria-label="选择复核节点"
            clearable
          >
            <el-option
              v-for="t in reviewers"
              :key="t.node"
              :label="(t.name || t.node) + ' · ' + t.node"
              :value="t.node"
            />
          </el-select>
        </template>
        <p v-if="!reviewers.length">没有可唯一匹配的下游人工任务，未评估。</p>
        <p v-else-if="!review">选定复核节点后，可查看驳回率、人机一致率与决策差异。</p>
        <template v-else>
          <el-table :data="results">
            <el-table-column v-if="compare" label="流程版本" width="92"
              ><template #default="{ row }"
                >V{{ scope.get(row.definition) }}</template
              ></el-table-column
            >
            <el-table-column label="Agent / 节点" min-width="170"
              ><template #default="{ row }"
                >{{ row.name || row.code }} · V{{ row.version }}
                <small>{{ row.node }}</small></template
              ></el-table-column
            >
            <el-table-column prop="total" label="匹配任务" min-width="92" />
            <el-table-column prop="reviewed" label="人工处理" min-width="92" />
            <el-table-column label="下游驳回率" min-width="150"
              ><template #default="{ row }">{{
                ratio(row.rejected, row.reviewed)
              }}</template></el-table-column
            >
            <el-table-column label="人机一致率" min-width="150"
              ><template #default="{ row }">{{
                ratio(row.agreed, row.comparable)
              }}</template></el-table-column
            >
          </el-table>
          <p>
            仅比较 decision 为 APPROVE 或 REJECT 的建议与人工通过或退回操作。无可比样本显示“—”。
          </p>
          <p v-if="differences.length">
            当前流程 V{{ flow.version }} 的决策差异 · 最近 {{ differences.length }} 条（最多 20 条）
          </p>
          <div v-for="d in differences" :key="d.run" class="diff">
            <span>{{ d.node }} · #{{ d.run }}</span>
            <span
              >建议{{ d.proposal === 'APPROVE' ? '通过' : '拒绝' }} → 人工{{
                d.action === 'TASK_APPROVED' ? '通过' : '驳回'
              }}</span
            >
            <router-link :to="{ name: 'process-instance-detail', params: { id: d.instance } }"
              >查看实例 →</router-link
            >
          </div>
        </template>
      </DataTablePanel>
    </template>
    <DecisionReviews
      v-if="tenant && hasAccess(auth.user, reviewAccess)"
      :key="tenant"
      ref="reviews"
      :tenant="tenant"
      :differences="differences"
    />
  </DirectoryPageShell>
</template>
<style scoped>
.compare {
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.analytics .metric-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
@media (max-width: 1250px) {
  .analytics .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 620px) {
  .analytics .metric-grid {
    grid-template-columns: 1fr;
  }
}

.analytics.directory-page.management-page > .data-table-panel {
  flex: none;
  min-height: 0;
}
.filters,
.periods,
.diff {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.filters {
  justify-content: space-between;
}
.filters .el-select {
  width: min(100%, 380px);
}
.periods {
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  border-radius: 10px;
  padding: 4px;
  gap: 2px;
}
.periods button {
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
  padding: 6px 14px;
  border-radius: 7px;
}
.periods [aria-pressed='true'] {
  background: var(--el-color-primary);
  color: white;
}
.analytics small {
  color: var(--color-text-secondary, #64748b);
  margin-left: 5px;
}
.analytics p,
.diff {
  margin: 0;
  padding: 14px 18px;
  font-size: 13px;
  line-height: 1.65;
}
.diff {
  border-top: 1px solid var(--color-border);
  justify-content: space-between;
}
.diff a {
  color: var(--el-color-primary);
  font-weight: 600;
}
.analytics :deep(.section-header .el-select) {
  width: 215px;
}
</style>
