<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus } from '@lucide/vue'
import { useQueries, useQuery } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import { agentApi } from '../api'
import { fieldMismatches, type DelegationField } from '../toolPolicy'
import type { AgentDelegation } from '../types'

const props = defineProps<{
  readonly: boolean
  definitionId?: number
  resultFields: DelegationField[]
}>()
const policy = defineModel<AgentDelegation>({ required: true })
const auth = useAuthStore()
const keyword = ref('')
const tenant = computed(() => auth.user?.tenantCode)
const versions = useQuery({
  queryKey: computed(() => ['agent-delegation-versions', tenant.value, keyword.value]),
  queryFn: () =>
    agentApi.publishedVersions({
      pageNum: 1,
      pageSize: 100,
      ...(/^#[1-9][0-9]*$/.test(keyword.value)
        ? { versionId: Number(keyword.value.slice(1)) }
        : { keyword: keyword.value || undefined }),
    }),
  enabled: computed(() => !!tenant.value),
})
function search(value: string) {
  keyword.value = value.trim()
}

function setResultFields(fields: string[]) {
  if (fields.length) policy.value.result_fields = [...fields]
  else delete policy.value.result_fields
}

// Rehydrate out-of-page selections by exact version ID. Missing versions stay visible;
// saving a different field must never silently change an expert binding.
const selectedIds = computed(() => [
  ...new Set(
    policy.value.experts
      .map((e) => e.version_id)
      .filter((id) => id > 0 && !versions.data.value?.records.some((row) => row.id === id)),
  ),
])
const selections = useQueries({
  queries: computed(() =>
    selectedIds.value.map((versionId) => ({
      queryKey: ['agent-delegation-selection', tenant.value, versionId],
      queryFn: () => agentApi.publishedVersions({ pageNum: 1, pageSize: 1, versionId }),
      staleTime: 30_000,
      enabled: !!tenant.value && versions.isFetched.value,
    })),
  ),
})
const available = computed(() => {
  const all = new Map((versions.data.value?.records ?? []).map((entry) => [entry.id, entry]))
  for (const query of selections.value) {
    for (const entry of query.data?.records ?? []) all.set(entry.id, entry)
  }
  return all
})
function expertIssue(id: number) {
  if (!id) return ''
  const item = available.value.get(id)
  if (!item) {
    const query = selections.value[selectedIds.value.indexOf(id)]
    if (!query || query.isPending) return ''
    return query.isError
      ? '读取专家版本失败，已保留版本编号。'
      : '已选版本不可用，请确认专家仍已启用并发布。'
  }
  if (item.executionMode !== 'PLATFORM_AGENT' || item.definitionId === props.definitionId)
    return '请选择另一项已发布的平台 Agent。'
  const conflicts = fieldMismatches(
    policy.value.result_fields,
    props.resultFields,
    item.outputSchema,
  )
  return conflicts.length ? '专家输出缺少同名同类型的必填字段 ' + conflicts.join('、') : ''
}
const options = computed(() => {
  const candidates = [...available.value.values()]
    .filter(
      (entry) =>
        entry.definitionId !== props.definitionId && entry.executionMode === 'PLATFORM_AGENT',
    )
    .map((entry) => ({
      value: entry.id,
      label: entry.agentName + ' · 版本 ' + entry.version + ' (#' + entry.id + ')',
    }))
  for (const expert of policy.value.experts) {
    if (expert.version_id && !candidates.some(({ value }) => value === expert.version_id)) {
      candidates.push({ value: expert.version_id, label: '已选版本 #' + expert.version_id })
    }
  }
  return candidates
})
</script>

<template>
  <section class="delegation" aria-label="子 Agent 委派">
    <header>
      <h4>子 Agent 委派</h4>
      <el-button
        v-if="!readonly"
        link
        type="primary"
        :disabled="policy.experts.length >= 8"
        @click="policy.experts.push({ alias: '', version_id: 0, description: '' })"
      >
        <Plus :size="14" />添加专家
      </el-button>
    </header>
    <p>
      主任务等待时把执行额度交给一位专家。若专家不适用或出现可改派的失败，主任务可在次数上限内改派其他专家。子任务不能再委派。
    </p>
    <div class="limits">
      <el-form-item label="委派次数上限">
        <el-select
          v-model="policy.max_children"
          :disabled="readonly"
          :options="[
            { value: 1, label: '1 次' },
            { value: 2, label: '2 次，可改派' },
          ]"
        />
      </el-form-item>
      <el-form-item label="子任务超时（秒）">
        <el-input-number
          v-model="policy.timeout_seconds"
          :min="1"
          :max="3600"
          :precision="0"
          controls-position="right"
          :disabled="readonly"
        />
      </el-form-item>
      <el-form-item label="主任务收尾预留（秒）">
        <el-input-number
          v-model="policy.reserve_seconds"
          :min="1"
          :max="3600"
          :precision="0"
          controls-position="right"
          :disabled="readonly"
        />
      </el-form-item>
    </div>
    <p>
      请选择其他已发布的平台 Agent，与主任务使用相同的 LangGraph v2
      制品、模型和输入契约。若子任务使用知识检索，主任务也须使用相同的检索 Profile
      并要求知识检索回执。
    </p>
    <el-form-item label="核对主子任务输出字段">
      <el-select
        :model-value="policy.result_fields ?? []"
        :options="resultFields"
        :multiple-limit="16"
        :disabled="readonly"
        multiple
        clearable
        filterable
        placeholder="可选，最多 16 个字段"
        no-data-text="请先在下方设置必填的顶层输出字段"
        @change="setResultFields"
      />
    </el-form-item>
    <p>
      仅支持顶层必填的字符串、布尔值、整数和数值。所有专家都要提供同名、同类型的必填字段。主任务和成功专家的字段值不一致时，系统会拦截结果。留空沿用原策略。
    </p>
    <div v-for="(expert, index) in policy.experts" :key="index" class="expert">
      <header>
        <strong>专家 {{ index + 1 }}</strong>
        <el-button
          v-if="!readonly"
          type="danger"
          link
          :aria-label="'删除专家 ' + (index + 1)"
          @click="policy.experts.splice(index, 1)"
          >删除</el-button
        >
      </header>
      <div class="target">
        <el-form-item label="专家别名">
          <el-input
            v-model="expert.alias"
            maxlength="40"
            :disabled="readonly"
            placeholder="如 repair"
          />
        </el-form-item>
        <el-form-item label="已发布版本">
          <el-select
            :model-value="expert.version_id || undefined"
            :options="options"
            :loading="versions.isFetching.value"
            remote
            filterable
            :remote-method="search"
            :disabled="readonly"
            placeholder="搜索名称或 #版本ID"
            no-data-text="未找到其他已发布的平台 Agent"
            @change="expert.version_id = $event"
          />
        </el-form-item>
      </div>
      <el-alert
        v-if="expertIssue(expert.version_id)"
        type="warning"
        :title="expertIssue(expert.version_id)"
        :closable="false"
      />
      <el-form-item label="专家职责">
        <el-input
          v-model="expert.description"
          maxlength="256"
          show-word-limit
          :disabled="readonly"
          placeholder="描述适用场景，帮助主任务选择专家"
        />
      </el-form-item>
    </div>
    <p v-if="versions.isError.value" role="alert">
      读取版本列表失败，已保留现有版本编号。<el-button
        link
        type="primary"
        @click="versions.refetch()"
        >重新加载</el-button
      >
    </p>
    <p v-if="!readonly">
      在工具集中移除「委派子 Agent」并保存，即可移除此配置。已有的其他工具策略会保留。
    </p>
  </section>
</template>

<style scoped>
.delegation,
.expert {
  display: grid;
  min-width: 0;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}
.expert {
  background: var(--color-surface);
  padding: var(--space-3);
  border: 1px solid var(--color-border-soft);
  border-radius: var(--radius-sm);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h4,
p {
  margin: 0;
  line-height: 1.6;
}
h4 {
  font-size: 14px;
}
p {
  font-size: 12px;
  color: var(--color-text-muted-strong);
}
.limits,
.target {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-3);
}
.target {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
}
.el-form-item {
  margin: 0;
  min-width: 0;
}
.el-input-number {
  width: 100%;
}
@media (max-width: 700px) {
  .limits,
  .target {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
