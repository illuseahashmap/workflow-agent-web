<script setup lang="ts">
import { ref, watch } from 'vue'
import { agentRunApi } from '../api'
import type { GraphCheckpoint } from '../types'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatDateTime } from '@/utils/format'
import RunSnapshot from './RunSnapshot.vue'

const props = defineProps<{ runId: number }>()
const items = ref<GraphCheckpoint[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const loaded = ref(false)
const error = ref('')
let revision = 0
const sourceLabels: Record<string, string> = {
  input: '输入',
  loop: '图执行',
  update: '状态更新',
  fork: '分叉',
}

async function load(more = false) {
  if (loading.value) return
  const requestRevision = revision
  loading.value = true
  error.value = ''
  try {
    const page = await agentRunApi.graphCheckpoints(
      props.runId,
      more ? (cursor.value ?? undefined) : undefined,
    )
    if (requestRevision !== revision) return
    if (page.availability !== 'AVAILABLE') {
      error.value =
        page.availability === 'NOT_CONFIGURED'
          ? '尚未配置检查点历史服务。请配置后刷新；这不代表没有历史记录。'
          : '检查点历史暂时无法读取，请稍后重试。已有记录不受影响。'
      return
    }
    const combined = more ? [...items.value, ...page.items] : page.items
    items.value = Array.from(new Map(combined.map((item) => [item.checkpointId, item])).values())
    cursor.value = page.nextCursor
    loaded.value = true
  } catch {
    if (requestRevision === revision) error.value = '读取检查点历史失败，请重试。'
  } finally {
    if (requestRevision === revision) loading.value = false
  }
}

watch(
  () => props.runId,
  () => {
    revision++
    items.value = []
    cursor.value = null
    loaded.value = false
    loading.value = false
    void load()
  },
  { immediate: true },
)
</script>

<template>
  <section class="checkpoint-history" v-loading="loading">
    <div class="history-toolbar">
      <p>
        按时间从新到旧读取图数据库中的检查点。展开可查看父检查点、操作引用和当时的图状态；仅查看，不触发恢复执行。
      </p>
      <el-button :disabled="loading" @click="load()">刷新历史</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="warning" :closable="false" show-icon />
    <el-empty v-if="loaded && !items.length && !error" description="此运行尚未产生检查点" />
    <el-table v-if="items.length" :data="items" row-key="checkpointId">
      <el-table-column type="expand">
        <template #default="{ row }">
          <div class="checkpoint-detail">
            <dl>
              <dt>检查点 ID</dt>
              <dd>{{ row.checkpointId }}</dd>
              <dt>父检查点 ID</dt>
              <dd>{{ row.parentCheckpointId || '无（初始检查点）' }}</dd>
              <dt>写入节点</dt>
              <dd>{{ row.nodes.join('、') || '未记录' }}</dd>
              <dt>后续节点</dt>
              <dd>{{ row.nextNodes.join('、') || '无待执行节点' }}</dd>
              <dt>已持久化任务写入</dt>
              <dd>{{ row.pendingTasks.length }}</dd>
            </dl>
            <details v-if="row.pendingTasks.length">
              <summary>查看任务与通道</summary>
              <pre>{{ JSON.stringify(row.pendingTasks, null, 2) }}</pre>
            </details>
            <h4>当时的图状态</h4>
            <p v-if="row.truncated">状态正文过长，已截断展示。</p>
            <RunSnapshot :snapshot="row.stateJson" />
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="step" label="图步数" width="80" />
      <el-table-column label="保存时间" min-width="175"
        ><template #default="{ row }">{{
          formatDateTime(row.createdAt)
        }}</template></el-table-column
      >
      <el-table-column label="图状态" min-width="130"
        ><template #default="{ row }"
          ><StatusBadge v-if="row.status" :status="row.status" /><span v-else
            >初始化</span
          ></template
        ></el-table-column
      >
      <el-table-column label="来源" width="100"
        ><template #default="{ row }">{{
          sourceLabels[row.source] || row.source || '—'
        }}</template></el-table-column
      >
      <el-table-column prop="checkpointId" label="检查点 ID" min-width="280" />
    </el-table>
    <div v-if="loaded && items.length" class="history-toolbar">
      <span>已加载 {{ items.length }} 条{{ cursor ? '，还有更早记录' : '，已到最早检查点' }}</span>
      <el-button v-if="cursor" :disabled="loading" @click="load(true)">加载更早记录</el-button>
    </div>
  </section>
</template>

<style scoped>
.checkpoint-history {
  min-width: 0;
}
.history-toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  justify-content: space-between;
  margin-block: 16px;
  flex-wrap: wrap;
}
p {
  color: var(--el-text-color-secondary);
  flex: 1;
  min-width: 220px;
}
.checkpoint-detail {
  padding: 16px;
  container-type: inline-size;
}
dl {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  gap: 12px 16px;
}
dt,
dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
dt {
  color: var(--el-text-color-secondary);
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 320px;
  overflow: auto;
}
summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
@container (max-width: 440px) {
  dl {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
