<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  listReviews,
  saveReview,
  checkReview,
  reasons,
  outcome,
  type Review,
  type Reason,
} from '../reviews'

const props = defineProps<{
  tenant: string
  differences: { run: string; action: string; node: string }[]
}>()
const { data, isError, refetch } = useQuery({
  queryKey: computed(() => ['decision-reviews', props.tenant]),
  queryFn: listReviews,
  gcTime: 0,
})
const pending = computed(() =>
  props.differences.filter((d) => !data.value?.some((r) => r.run === d.run)),
)
const cases = computed(() => data.value?.filter((r) => r.expected) ?? [])
const reason = ref<Reason>('AGENT_ERROR')
const selected = ref('')
const fixture = ref('')
const include = ref(false)
const busy = ref(false)
const eligible = computed(() => !['NEW_INFO', 'NORMAL'].includes(reason.value))
function select(run: string) {
  selected.value = run
  reason.value = 'AGENT_ERROR'
  fixture.value = ''
  include.value = false
}
async function perform(action: () => Promise<unknown>) {
  busy.value = true
  try {
    await action()
    select('')
    await refetch()
  } catch {
    ElMessage.error('操作未完成，请刷新并检查权限或草稿状态')
  } finally {
    busy.value = false
  }
}
async function check(row: Review) {
  await ElMessageBox.confirm(
    '将合成样例和草稿提示词发送给供应商 ' +
      row.provider +
      '，可能产生调用费用。确认已脱敏并获准发送？',
    '验证草稿 V' + row.draft,
    { confirmButtonText: '确认验证' },
  )
  await perform(() => checkReview(row))
}
defineExpose({ refetch })
</script>
<template>
  <section class="reviews">
    <h3>差异复核与发布前回归</h3>
    <p v-if="isError">复核记录加载失败，请刷新重试。</p>
    <template v-else-if="data">
      <div v-for="item in differences" :key="item.run">
        <span>#{{ item.run }} · {{ item.node }} · </span>
        <el-button
          v-if="pending.includes(item)"
          link
          type="primary"
          :disabled="busy"
          @click="select(item.run)"
          >复核差异</el-button
        >
        <span v-else>{{ reasons[data.find((r) => r.run === item.run)!.reason] }}</span>
        <form
          v-if="selected === item.run"
          @submit.prevent="
            perform(() =>
              saveReview(item.run, reason, eligible && include ? fixture.trim() : undefined),
            )
          "
        >
          <label
            >原因
            <select v-model="reason">
              <option v-for="(label, key) in reasons" :key="key" :value="key">{{ label }}</option>
            </select></label
          >
          <label v-if="eligible"
            ><input type="checkbox" v-model="include" /> 确认人工{{
              item.action === 'TASK_APPROVED' ? '通过' : '驳回'
            }}正确，加入回归</label
          >
          <textarea
            v-if="eligible && include"
            v-model="fixture"
            required
            maxlength="2000"
            placeholder="仅填写可保存的合成输入，禁止粘贴原始业务数据、个人信息或密钥。"
          />
          <span>保存后不可修改。</span>
          <el-button
            native-type="submit"
            type="primary"
            :disabled="busy || (eligible && include && !fixture.trim())"
            >保存复核</el-button
          >
          <el-button :disabled="busy" @click="select('')">取消</el-button>
        </form>
      </div>
      <p>
        当前租户共
        {{ cases.length }} 条回归样例，跨流程和时间范围展示。只验证纯模型草稿，不触发业务工具。
      </p>
      <article v-for="row in cases" :key="row.run">
        <strong>{{ row.agent }} V{{ row.original }} · #{{ row.run }}</strong>
        <span>{{ reasons[row.reason] }} · 预期 {{ row.expected }}</span>
        <details>
          <summary>合成输入</summary>
          <pre>{{ row.fixture }}</pre>
        </details>
        <span>
          {{ row.draft ? 'V' + row.draft : '' }} {{ row.actual ?? '' }} · {{ outcome(row) }}</span
        >
        <el-button
          v-if="row.mode === 'MODEL_ONLY' && row.provider"
          :disabled="busy"
          @click="check(row).catch(() => {})"
          >验证草稿</el-button
        >
      </article>
    </template>
  </section>
</template>
<style scoped>
.reviews {
  padding: 16px 20px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  font-size: 14px;
  line-height: 1.9;
}
h3 {
  margin: 0;
}
article,
form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  border-top: 1px solid var(--el-border-color-light);
  padding: 12px 0;
}
p {
  color: var(--el-text-color-secondary);
}
textarea {
  width: 100%;
  min-height: 72px;
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
select,
textarea {
  border: 1px solid var(--el-border-color);
  padding: 8px;
  border-radius: 5px;
}
summary {
  cursor: pointer;
}
</style>
