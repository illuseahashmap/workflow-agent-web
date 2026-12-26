<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { yuan } from '../familyBudget'
import type { FamilyBudgetLedger } from '../types'

const props = defineProps<{ budget: FamilyBudgetLedger }>()
const tokens = new Intl.NumberFormat('zh-CN')
const rows = computed(() => {
  const b = props.budget
  return [
    ['整组上限', b.maxTokens, b.maxCostMicros],
    ['已结算', b.usedTokens, b.usedCostMicros],
    ['预占中', b.heldTokens, b.heldCostMicros],
    ['剩余额度', b.remainingTokens, b.remainingCostMicros],
  ] as const
})
</script>

<template>
  <section class="budget" aria-label="整组模型预算">
    <header>
      <strong>整组模型预算</strong>
      <StatusBadge v-if="budget.blocked" status="BLOCKED" label="已阻止后续调用" tone="danger" />
      <span>主任务 #{{ budget.rootRunId }} · 费率版本 {{ budget.priceVersion }}</span>
    </header>
    <table>
      <thead>
        <tr>
          <th scope="col">预算分配</th>
          <th scope="col">Token</th>
          <th scope="col">费用（元）</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[title, count, cost] in rows" :key="title">
          <th scope="row">{{ title }}</th>
          <td>{{ Number.isSafeInteger(count) ? tokens.format(count) : '—' }}</td>
          <td>{{ budget.currency === 'CNY' ? yuan(cost) : '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p>主任务及全部子任务共享此额度。费用按本次运行锁定的费率计算。</p>
    <p v-if="budget.pendingCalls">
      有 {{ budget.pendingCalls }} 次调用待核实用量，暂保留预占额度。
    </p>
  </section>
</template>

<style scoped>
.budget {
  margin-bottom: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-4);
  font-size: 14px;
  color: var(--color-text);
}
header {
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
  align-items: center;
}
header span {
  margin-left: auto;
  overflow-wrap: anywhere;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  margin-block: var(--space-2);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
th,
td {
  border-bottom: 1px solid var(--color-border);
  padding: var(--space-2) 0;
  overflow-wrap: anywhere;
}
th:first-child {
  text-align: left;
  width: 25%;
}
tbody th {
  font-weight: 400;
}
tbody tr:last-child,
tbody tr:last-child th {
  font-weight: 650;
}
header span,
p {
  margin-block: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
</style>
