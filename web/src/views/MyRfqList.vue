<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  fetchRfqs,
  fetchQuotes,
  type RfqListItem,
} from '../api/rfq'
import MyQuoteDrawer from '../components/MyQuoteDrawer.vue'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'QUOTING', label: '询价中', tagType: 'warning' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'AWARDED', label: '已定标', tagType: 'success' as const },
  { value: 'VOID', label: '已作废', tagType: 'danger' as const },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const QUOTE_STATUS_META: Record<
  string,
  { label: string; tagType: 'success' | 'info' | 'warning' }
> = {
  SUBMITTED: { label: '已报价', tagType: 'warning' },
  AWARDED: { label: '已中标', tagType: 'success' },
  LOST: { label: '未中标', tagType: 'info' },
}

function quoteStatusMeta(status: string) {
  return QUOTE_STATUS_META[status]
}

interface MyRfqRow extends RfqListItem {
  /** null 表示未报价，undefined 表示报价状态请求失败 */
  quoteStatus: string | null | undefined
}

const loading = ref(true)
const rows = ref<MyRfqRow[]>([])

async function load() {
  loading.value = true
  try {
    const res = await fetchRfqs({ pageSize: 100 })
    const statusEntries = await Promise.all(
      res.items.map(
        async (item): Promise<[string, string | null | undefined]> => {
          try {
            const quotes = await fetchQuotes(item.id, true)
            return [item.id, quotes.items[0]?.status ?? null]
          } catch {
            return [item.id, undefined]
          }
        },
      ),
    )
    const statusMap = new Map(statusEntries)
    rows.value = res.items.map((item) => ({
      ...item,
      quoteStatus: statusMap.get(item.id),
    }))
  } finally {
    loading.value = false
  }
}

const drawerVisible = ref(false)
const activeRfqId = ref('')

function openQuote(row: MyRfqRow) {
  activeRfqId.value = row.id
  drawerVisible.value = true
}

function handleSaved() {
  load()
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__top">
      <span class="page__hint">
        这里是邀请你报价的询价单，状态为「询价中」的可以报价或修改报价
      </span>
      <el-button :loading="loading" @click="load">刷新</el-button>
    </div>

    <el-card shadow="never">
      <el-table
        v-loading="loading"
        element-loading-text="加载中..."
        :data="rows"
        row-key="id"
        border
        stripe
        style="width: 100%"
      >
        <el-table-column prop="rfqNo" label="询价单号" width="110" />

        <el-table-column label="需求标题" min-width="124">
          <template #default="{ row }">
            <div class="demand-cell">
              <el-tooltip :content="row.demandTitle" placement="top">
                <div class="demand-cell__title">{{ row.demandTitle }}</div>
              </el-tooltip>
              <el-tooltip :content="row.demandNo" placement="top">
                <div class="demand-cell__no">{{ row.demandNo }}</div>
              </el-tooltip>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status)?.tagType ?? 'info'" size="small">
              {{ statusMeta(row.status)?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="我的报价" width="96" align="center">
          <template #default="{ row }">
            <span v-if="row.quoteStatus === undefined">—</span>
            <el-tag
              v-else-if="row.quoteStatus === null"
              type="info"
              size="small"
              effect="plain"
            >
              未报价
            </el-tag>
            <el-tag
              v-else
              :type="quoteStatusMeta(row.quoteStatus)?.tagType ?? 'info'"
              size="small"
              effect="plain"
            >
              {{ quoteStatusMeta(row.quoteStatus)?.label ?? row.quoteStatus }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="截止时间" width="140">
          <template #default="{ row }">{{ formatDateTime(row.deadline) }}</template>
        </el-table-column>

        <el-table-column label="操作" width="96" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openQuote(row)">
              查看并报价
            </el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂时没有邀请你报价的询价单" />
        </template>
      </el-table>
    </el-card>

    <MyQuoteDrawer
      v-model:visible="drawerVisible"
      :rfq-id="activeRfqId"
      @saved="handleSaved"
    />
  </div>
</template>

<style scoped>
.page {
  padding: 24px;
  min-height: 100vh;
  box-sizing: border-box;
  background: #f5f7fa;
}

.page__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.page__hint {
  font-size: 13px;
  color: #909399;
}

.demand-cell {
  min-width: 0;
}

.demand-cell__title,
.demand-cell__no {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.demand-cell__title {
  line-height: 20px;
}

.demand-cell__no {
  font-size: 12px;
  line-height: 16px;
  color: #909399;
}
</style>
