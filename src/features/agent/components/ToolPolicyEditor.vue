<script setup lang="ts">
import { computed } from 'vue'
import { Layers, Plus } from '@lucide/vue'
import {
  DELEGATE_AGENT,
  upgradeToolPolicy,
  type PolicyForm,
  type DelegationField,
} from '../toolPolicy'
import DelegationEditor from './DelegationEditor.vue'

type Option = { value: string; label: string }
const props = defineProps<{
  definitionId?: number
  resultFields: DelegationField[]
  tools: Option[]
  fields: Option[]
  decisions: string[]
  checklist: string[]
  verification: boolean
  issue: string
  readonly: boolean
}>()
const policy = defineModel<PolicyForm>({ required: true })
const locked = computed(() => props.readonly || policy.value.legacy)
const shared = computed(() =>
  props.tools.filter(
    (tool) =>
      policy.value.common.includes(tool.value) &&
      (!props.checklist.length || props.checklist.includes(tool.value)),
  ),
)
const exclusive = computed(() =>
  props.tools.filter(
    (tool) => tool.value !== DELEGATE_AGENT && !policy.value.common.includes(tool.value),
  ),
)
const required = computed(() =>
  props.tools.filter((tool) => policy.value.required.includes(tool.value)),
)
const outcomes = computed(() => props.decisions.map((value) => ({ value, label: value })))
function enable() {
  if (
    policy.value.enabled &&
    !policy.value.existing &&
    !policy.value.common.length &&
    !policy.value.groups.length &&
    props.tools.length <= 8
  ) {
    policy.value.common = props.tools.map(({ value }) => value)
  }
}
</script>

<template>
  <section class="tool-policy" aria-label="工具策略">
    <header class="row">
      <h3><Layers :size="17" />工具策略</h3>
      <el-switch
        v-model="policy.enabled"
        aria-label="启用工具策略"
        :disabled="readonly || !!policy.error || !!policy.delegation"
        @change="enable"
      />
    </header>
    <p v-if="!policy.enabled && !policy.error">
      {{
        policy.existing
          ? '保存后将移除此版本的工具策略。'
          : '按业务分类限制可见工具，或要求在回答前取得指定工具的回执。仅适用于 LangGraph v2。'
      }}
    </p>
    <template v-if="policy.enabled">
      <div v-if="policy.legacy" class="legacy">
        <p>
          旧版要求先执行前置工具，随后只开放公共工具和命中组。升级后前置工具也会保留在公共工具中。
        </p>
        <el-button v-if="!readonly" link type="primary" @click="upgradeToolPolicy(policy)"
          >升级并编辑</el-button
        >
      </div>
      <p v-else>发布前请在「运行引擎」选择 LangGraph v2。模型可在允许范围内自行决定调用顺序。</p>
      <div class="block">
        <div class="row">
          <h4>公共工具</h4>
          <span>{{ policy.common.length }} / 8</span>
        </div>
        <el-select
          v-model="policy.common"
          multiple
          filterable
          :multiple-limit="8"
          :disabled="locked"
          aria-label="公共工具"
          :options="tools"
          placeholder="从上方工具集中选择"
        />
        <div class="grid">
          <el-form-item label="回答前必须取得回执">
            <el-select
              v-model="policy.required"
              multiple
              filterable
              :disabled="locked"
              :options="shared"
              placeholder="可选，先选择公共工具"
            />
          </el-form-item>
          <el-form-item label="必须先调用的工具">
            <el-select
              v-model="policy.first"
              clearable
              filterable
              :disabled="locked"
              :options="required"
              :value-on-clear="''"
              placeholder="无前置限制"
            />
          </el-form-item>
        </div>
        <p v-if="checklist.length">
          事实清单要求核实
          {{ checklist.join('、') }} 的结果。请将这些工具加入公共工具，其他公共工具不会开放。
        </p>
        <p v-if="verification && !policy.legacy">
          证据核验要求通过必需回执或事实清单获取知识检索结果。
        </p>
        <p v-if="!policy.legacy">
          必需回执不限定顺序。只有其他工具依赖某个结果时，再指定前置工具。
        </p>
      </div>
      <DelegationEditor
        v-if="policy.delegation"
        v-model="policy.delegation"
        :readonly="locked"
        :definition-id="definitionId"
        :result-fields="resultFields"
      />
      <div class="block">
        <div class="row">
          <h4>业务工具组</h4>
          <el-button
            v-if="!locked"
            link
            type="primary"
            :disabled="!!checklist.length || policy.groups.length >= 64"
            @click="policy.groups.push({ value: '', tools: [] })"
            ><Plus :size="14" />添加分组</el-button
          >
        </div>
        <p v-if="checklist.length">已有事实清单，不能另设业务工具组。</p>
        <p v-else>
          输入值精确匹配时增加该组工具，每轮合计最多 8 个。组内专属工具需先从公共工具中移除。
        </p>
        <template v-if="policy.groups.length">
          <el-form-item label="分类字段">
            <el-select
              v-model="policy.selector"
              :options="fields"
              filterable
              :disabled="locked"
              placeholder="选择输入中的文本字段"
            />
          </el-form-item>
          <div v-for="(group, index) in policy.groups" :key="index" class="group">
            <el-input
              v-model="group.value"
              :aria-label="`第 ${index + 1} 组分类值`"
              :disabled="locked"
              maxlength="128"
              placeholder="分类值，如维修"
            />
            <el-select
              v-model="group.tools"
              multiple
              filterable
              :aria-label="`第 ${index + 1} 组专属工具`"
              :options="exclusive"
              :disabled="locked"
              placeholder="组内专属工具"
            />
            <el-button v-if="!locked" link type="danger" @click="policy.groups.splice(index, 1)"
              >删除</el-button
            >
          </div>
        </template>
      </div>
      <div class="block">
        <div class="row">
          <h4>缺项时限制决策</h4>
          <el-button
            v-if="!locked"
            link
            type="primary"
            :disabled="policy.guards.length >= 16"
            @click="policy.guards.push({ pointers: [], unknown_values: [], allow_only: [] })"
          >
            <Plus :size="14" />添加约束</el-button
          >
        </div>
        <p>任一选中字段缺失、为空或匹配缺项标记时触发。多条约束同时生效时，只允许共同的决策。</p>
        <div v-for="(guard, index) in policy.guards" :key="index" class="constraint">
          <div class="row">
            <strong>约束 {{ index + 1 }}</strong>
            <el-button v-if="!locked" link type="danger" @click="policy.guards.splice(index, 1)"
              >删除约束</el-button
            >
          </div>
          <el-form-item label="检查的输入字段">
            <el-select
              v-model="guard.pointers"
              :options="fields"
              multiple
              filterable
              :multiple-limit="32"
              :disabled="locked"
              placeholder="选择一个或多个文本字段"
            />
          </el-form-item>
          <div class="grid">
            <el-form-item label="额外缺项标记">
              <el-select
                v-model="guard.unknown_values"
                multiple
                filterable
                allow-create
                default-first-option
                :reserve-keyword="false"
                :multiple-limit="16"
                :disabled="locked"
                placeholder="输入如「未知」后回车"
              />
            </el-form-item>
            <el-form-item label="只允许以下决策">
              <el-select
                v-model="guard.allow_only"
                :options="outcomes"
                multiple
                filterable
                :multiple-limit="32"
                :disabled="locked"
                placeholder="选择 decision 的可选值"
              />
            </el-form-item>
          </div>
        </div>
      </div>
    </template>
    <el-alert v-if="issue" :title="issue" :closable="false" type="warning" show-icon />
  </section>
</template>

<style scoped>
.tool-policy {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  margin-bottom: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-muted);
  color: var(--color-text);
  font-size: 13px;
}
.row,
h3 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.row {
  justify-content: space-between;
}
.row span,
p {
  color: var(--color-text-muted-strong);
  font-size: 12px;
}
h3,
h4,
p {
  margin: 0;
  line-height: 1.6;
}
h3 {
  font-size: 15px;
  color: var(--color-text-strong);
}
h3 svg {
  color: var(--color-primary);
}
h4 {
  font-size: 14px;
}
.block,
.constraint,
.legacy {
  display: grid;
  gap: var(--space-2);
  min-width: 0;
  padding-block: var(--space-3) var(--space-1);
  border-top: 1px solid var(--color-border);
}
.legacy,
.constraint {
  padding: var(--space-3);
  border: 1px solid var(--color-border-soft);
  background: var(--color-surface);
  border-radius: var(--radius-sm);
}
.group,
.grid {
  display: grid;
  align-items: start;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}
.group {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  align-items: center;
}
.tool-policy :deep(.el-select__selection .el-tag) {
  height: auto;
  min-height: 24px;
  padding-block: 3px;
}
.tool-policy :deep(.el-select__tags-text),
.tool-policy p {
  overflow-wrap: anywhere;
  white-space: normal;
  line-height: 1.5;
}
.tool-policy .el-form-item {
  margin: 0;
  min-width: 0;
}
@media (max-width: 640px) {
  .grid,
  .group {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
