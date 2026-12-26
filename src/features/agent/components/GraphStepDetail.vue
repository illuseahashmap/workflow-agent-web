<script setup lang="ts">
import RunSnapshot from './RunSnapshot.vue'
defineProps<{ step: Record<string, string | number | boolean | null | undefined> }>()
</script>
<template>
  <section class="step-detail">
    <dl>
      <dt>操作 ID</dt>
      <dd>{{ step.operationId || '—' }}</dd>
      <template v-if="step.reference"
        ><dt>回执标识</dt>
        <dd>{{ step.reference }}</dd></template
      >
      <template v-if="step.type === 'MODEL_CALL'">
        <dt>请求 ID</dt>
        <dd>{{ step.requestId || '尚未取得' }}</dd>
        <dt>执行代次 / 发送次数</dt>
        <dd>{{ step.generation ?? '—' }} / {{ step.physicalCalls ?? '—' }}</dd>
        <dt>输入 / 输出 Token</dt>
        <dd>{{ step.inputTokens ?? '—' }} / {{ step.outputTokens ?? '—' }}</dd>
        <dt>推理 Token</dt>
        <dd>{{ step.reasoningTokens ?? '—' }}</dd>
        <dt>结束原因</dt>
        <dd>{{ step.finishReason || '尚未取得' }}</dd>
      </template>
    </dl>
    <p v-if="step.type === 'MEMORY_DELIVERY'" class="step-note">
      来源关联、已装配范围和规则核查是不同状态。已装配不代表模型已收到或理解；响应已保存也不代表所有证据均已核实。
    </p>
    <p v-if="step.type === 'HISTORY_SEARCH'" class="step-note">
      命中会自动包含有限相邻正文；同源重叠范围合并。省略内容和未命中均不代表证据不存在。
    </p>
    <p v-if="step.type === 'PAGE_READ'" class="step-note">
      页范围采用 Unicode 码点半开区间。存在下一页时，本页不是完整原文。
    </p>
    <h4>
      {{
        step.type === 'ARGUMENTS'
          ? '调用参数'
          : step.type === 'VALIDATION'
            ? '校验依据'
            : '返回内容'
      }}
    </h4>
    <p v-if="step.detailTruncated" class="step-note">
      内容较长，仅展示前 16,384 字符，可能不是完整 JSON。
    </p>
    <RunSnapshot
      v-if="typeof step.detailJson === 'string' && step.detailJson"
      :snapshot="step.detailJson"
      :delegation="step.type === 'TOOL_RECEIPT' && step.tool === 'delegate_agent'"
    />
    <p v-else class="step-note">尚无可展示的持久化内容。请结合运行状态、错误码和回执标识排查。</p>
  </section>
</template>
<style scoped>
.step-detail {
  padding: 8px 12px;
  min-width: 0;
  container-type: inline-size;
}
dl {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 10px 16px;
  margin: 0;
}
dt {
  color: var(--el-text-color-secondary);
}
dt,
dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}
dd {
  font-family: var(--font-mono);
  font-size: 12px;
}
h4 {
  margin: 20px 0 12px;
}
.step-note {
  color: var(--el-text-color-secondary);
}
@container (max-width: 440px) {
  dl {
    grid-template-columns: minmax(0, 1fr);
  }
  dd {
    margin-bottom: 8px;
  }
}
</style>
