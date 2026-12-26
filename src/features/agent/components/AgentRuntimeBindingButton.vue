<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElRadio, ElRadioGroup } from 'element-plus'
import { getErrorMessage } from '@/api/http'
import { agentApi } from '../api'
import { budgetMatches, parseTokenLimit, parseYuan, yuan } from '../familyBudget'
import type { AgentRuntimeBinding, AgentVersion } from '../types'

const props = defineProps<{ version: AgentVersion }>()
const visible = ref(false)
const busy = ref(false)
const error = ref('')
const configuration = ref<AgentRuntimeBinding>()
const limitEnabled = ref(false)
const tokenInput = ref('')
const costInput = ref('')
const tokenLimit = computed(() => parseTokenLimit(tokenInput.value))
const costLimit = computed(() => parseYuan(costInput.value))
const editable = computed(() => props.version.status === 'DRAFT')
const valid = computed(() => {
  const value = configuration.value
  return (
    value &&
    (!limitEnabled.value ||
      (value.backend === 'LANGGRAPH' && tokenLimit.value && costLimit.value)) &&
    (!props.version.toolPolicy?.delegation || value.backend === 'LANGGRAPH') &&
    (value.backend === 'NATIVE' ||
      (/^[a-f0-9]{64}$/.test(value.artifactDigest || '') &&
        Number.isInteger(value.maxModelCalls) &&
        value.maxModelCalls >= 1 &&
        value.maxModelCalls <= 100 &&
        Number.isInteger(value.maxToolCalls) &&
        value.maxToolCalls >= 0 &&
        value.maxToolCalls <= 200))
  )
})

async function open() {
  visible.value = true
  busy.value = true
  error.value = ''
  configuration.value = undefined
  try {
    const value = await agentApi.runtime(props.version.id)
    const limit = value.familyBudget
    limitEnabled.value = !!limit?.enabled
    tokenInput.value = limit?.enabled ? String(limit.maxTokens) : ''
    costInput.value = limit?.enabled ? yuan(limit.maxCostMicros) : ''
    configuration.value = value
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function save() {
  if (!editable.value || !valid.value || !configuration.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const value: AgentRuntimeBinding = { ...configuration.value }
    if (value.backend === 'NATIVE') value.artifactDigest = null
    if (limitEnabled.value) {
      if (!tokenLimit.value || !costLimit.value) return
      value.familyBudget = {
        enabled: true,
        maxTokens: tokenLimit.value,
        maxCostMicros: costLimit.value,
      }
    } else if (value.familyBudget?.enabled) {
      value.familyBudget = { enabled: false }
    } else {
      delete value.familyBudget
    }
    const saved = await agentApi.configureRuntime(props.version.id, value)
    if (!budgetMatches(value.familyBudget, saved.familyBudget)) {
      error.value =
        '平台返回的整组预算与本次设置不同。请核对后端版本并重新打开配置，确认前请勿发布。'
      return
    }
    configuration.value = saved
    ElMessage.success('运行引擎配置已保存，发布后锁定')
    visible.value = false
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <el-button link type="primary" @click="open">运行引擎</el-button>
  <el-dialog
    v-model="visible"
    title="版本运行引擎"
    width="min(640px, 96vw)"
    top="4vh"
    append-to-body
  >
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <p v-if="version.toolPolicy?.delegation">
      子 Agent 委派需要 LangGraph
      v2。主子任务共享调用预算，请为专家执行、可能的改派和主任务收尾预留调用次数。
    </p>
    <p v-else>运行引擎与调用预算随版本发布锁定。已有版本默认使用原生执行。</p>
    <el-form v-if="configuration" label-position="top" :disabled="busy || !editable">
      <el-form-item label="执行引擎">
        <el-radio-group v-model="configuration.backend">
          <el-radio
            value="NATIVE"
            :disabled="busy || !editable || !!version.toolPolicy?.delegation || limitEnabled"
            >原生</el-radio
          >
          <el-radio
            value="LANGGRAPH"
            :disabled="busy || !editable || version.executionMode !== 'PLATFORM_AGENT'"
            >LangGraph</el-radio
          >
        </el-radio-group>
      </el-form-item>
      <template v-if="configuration.backend === 'LANGGRAPH'">
        <el-form-item label="已部署的图版本指纹（SHA-256）">
          <el-input v-model="configuration.artifactDigest" maxlength="64" />
        </el-form-item>
        <div class="budget-pair">
          <el-form-item label="每次运行的模型调用上限">
            <el-input-number
              v-model="configuration.maxModelCalls"
              :min="1"
              :max="100"
              :precision="0"
            />
          </el-form-item>
          <el-form-item label="每次运行的工具调用上限">
            <el-input-number
              v-model="configuration.maxToolCalls"
              :min="0"
              :max="200"
              :precision="0"
            />
          </el-form-item>
        </div>
        <section class="budget-options" aria-label="整组模型预算">
          <el-checkbox v-model="limitEnabled">限制整组 Token 和模型费用</el-checkbox>
          <p>
            作为主任务运行时，主任务、专家、改派、重试和核验共享上限。作为子任务时使用主任务的预算。
          </p>
          <template v-if="limitEnabled">
            <div class="budget-pair">
              <el-form-item
                label="整组 Token 上限"
                :error="!tokenLimit ? '请输入 1 至 1000000000000 的整数' : ''"
              >
                <el-input v-model="tokenInput" inputmode="numeric" placeholder="包含输入与输出" />
              </el-form-item>
              <el-form-item
                label="整组费用上限（元）"
                :error="!costLimit ? '请输入 0.000001 至 1000000 元，最多 6 位小数' : ''"
              >
                <el-input
                  v-model="costInput"
                  inputmode="decimal"
                  placeholder="人民币，最多 6 位小数"
                />
              </el-form-item>
            </div>
            <p>
              使用平台配置的模型费率。每次调用先预占额度，用量不明时保留预占。不含外部工具费用。启用前需配置受信网关和费率。
            </p>
            <p v-if="editable && !version.toolPolicy?.delegation">
              切换到原生执行前，请先取消整组预算限制。
            </p>
          </template>
        </section>
      </template>
      <el-alert
        v-if="!limitEnabled && configuration.familyBudget?.enabled"
        type="warning"
        title="保存后将移除此草稿的整组预算限制"
        :closable="false"
      />
    </el-form>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="editable" type="primary" :loading="busy" :disabled="!valid" @click="save"
        >保存</el-button
      >
    </template>
  </el-dialog>
</template>

<style scoped>
.budget-pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(245px, 100%), 1fr));
  column-gap: var(--space-4);
}
.budget-pair :deep(.el-form-item__error) {
  position: static;
}

.budget-options {
  border-top: 1px solid var(--color-border);
  padding-top: var(--space-2);
}
.budget-options p {
  margin: var(--space-1) 0 var(--space-3);
  color: var(--el-text-color-regular);
  line-height: 1.6;
  font-size: 13px;
}
</style>
