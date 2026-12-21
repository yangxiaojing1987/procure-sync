<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { queryExpress, type ExpressQueryResult } from '../api/express'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const COMPANY_OPTIONS = [
  { value: 'yuantong', label: '圆通' },
  { value: 'sf', label: '顺丰' },
  { value: 'zhongtong', label: '中通' },
  { value: 'yunda', label: '韵达' },
]

const nu = ref('')
const com = ref<string | undefined>(undefined)
const loading = ref(false)
const result = ref<ExpressQueryResult | null>(null)
let querySeq = 0

const trimmedNu = computed(() => nu.value.trim())
const canQuery = computed(() => trimmedNu.value.length >= 6)
const nuTooShort = computed(
  () => trimmedNu.value.length > 0 && trimmedNu.value.length < 6,
)

const sortedTracks = computed(() =>
  [...(result.value?.tracks ?? [])].sort((a, b) => {
    const ta = new Date(a.time).getTime()
    const tb = new Date(b.time).getTime()
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0
    if (Number.isNaN(ta)) return 1
    if (Number.isNaN(tb)) return -1
    return tb - ta
  }),
)

const degradedMessage = computed(() => {
  switch (result.value?.reason) {
    case 'no_key':
      return '未配置快递100 企业版权限，以下为模拟轨迹'
    case 'timeout':
      return '上游超时，已降级'
    case 'upstream_error':
      return '上游返回错误，已降级'
    default:
      return '物流查询已降级'
  }
})

function resetState() {
  querySeq += 1
  nu.value = ''
  com.value = undefined
  result.value = null
  loading.value = false
}

function handleVisibleChange(value: boolean) {
  if (!value) resetState()
  emit('update:visible', value)
}

async function handleQuery() {
  if (!canQuery.value || loading.value) return
  const seq = ++querySeq
  loading.value = true
  result.value = null
  try {
    const body: { nu: string; com?: string } = { nu: trimmedNu.value }
    const comValue = com.value?.trim()
    if (comValue) body.com = comValue
    const data = await queryExpress(body)
    if (seq === querySeq) result.value = data
  } catch {
    // http.ts 已统一弹出错误提示
    if (seq === querySeq) result.value = null
  } finally {
    if (seq === querySeq) loading.value = false
  }
}

function formatTrackTime(value: string) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value || '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) resetState()
  },
)
</script>

<template>
  <el-drawer
    :model-value="visible"
    title="物流轨迹查询"
    size="480px"
    :append-to-body="true"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div class="express-body">
      <el-form label-width="72px" @submit.prevent>
        <el-form-item label="运单号">
          <el-input
            v-model="nu"
            :maxlength="40"
            clearable
            placeholder="请输入运单号（6-40 位字母或数字）"
            @keyup.enter="handleQuery"
          />
          <div v-if="nuTooShort" class="nu-hint">运单号至少 6 位</div>
        </el-form-item>
        <el-form-item label="快递公司">
          <el-select
            v-model="com"
            clearable
            placeholder="自动识别（可选）"
            style="width: 100%"
          >
            <el-option
              v-for="item in COMPANY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            :loading="loading"
            :disabled="!canQuery"
            @click="handleQuery"
          >
            查询
          </el-button>
        </el-form-item>
      </el-form>

      <template v-if="result">
        <div class="result__header">
          <span class="result__state">{{ result.stateText }}</span>
          <el-tag
            :type="result.provider === 'mock' ? 'info' : 'success'"
            size="small"
          >
            {{ result.provider === 'mock' ? '模拟数据' : '快递100' }}
          </el-tag>
        </div>

        <el-alert
          v-if="result.degraded"
          class="result__alert"
          type="warning"
          :closable="false"
          :title="degradedMessage"
          show-icon
        />

        <el-timeline v-if="sortedTracks.length > 0">
          <el-timeline-item
            v-for="(track, index) in sortedTracks"
            :key="`${track.time}-${index}`"
            :timestamp="formatTrackTime(track.time)"
            placement="top"
          >
            {{ track.context }}
          </el-timeline-item>
        </el-timeline>
        <el-empty v-else description="暂无轨迹" />
      </template>
    </div>
  </el-drawer>
</template>

<style scoped>
.express-body {
  min-height: 200px;
}

.nu-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #f56c6c;
}

.result__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.result__state {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}

.result__alert {
  margin-bottom: 12px;
}
</style>
