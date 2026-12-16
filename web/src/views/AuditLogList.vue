<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import {
  fetchAuditLogs,
  type AuditLogItem,
  type AuditLogQuery,
} from '../api/audit'

const BIZ_TYPE_LABELS: Record<string, string> = {
  supplier: '供应商',
  material: '物料',
}

const ACTION_LABELS: Record<string, string> = {
  STATUS_CHANGE: '状态变更',
  CREATE: '新建',
  UPDATE: '修改',
  DELETE: '删除',
}

const BIZ_TYPE_OPTIONS = Object.entries(BIZ_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
)

const ACTION_OPTIONS = Object.entries(ACTION_LABELS).map(
  ([value, label]) => ({ value, label }),
)

const loading = ref(false)
const rows = ref<AuditLogItem[]>([])
const total = ref(0)

const query = reactive({
  page: 1,
  pageSize: 20,
  bizType: '',
  action: '',
  keyword: '',
  dateRange: null as [string, string] | null,
})

async function load() {
  loading.value = true
  try {
    // 只把真正有值的条件传给后端
    const params: AuditLogQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    if (query.bizType) params.bizType = query.bizType
    if (query.action) params.action = query.action
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    // 日期范围拆成 dateFrom / dateTo 两个参数，不直接传数组
    if (query.dateRange && query.dateRange.length === 2) {
      params.dateFrom = query.dateRange[0]
      params.dateTo = query.dateRange[1]
    }

    const res = await fetchAuditLogs(params)
    rows.value = res.items
    total.value = res.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  load()
}

function handleReset() {
  query.bizType = ''
  query.action = ''
  query.keyword = ''
  query.dateRange = null
  query.page = 1
  load()
}

function handlePageChange(page: number) {
  query.page = page
  load()
}

function handleSizeChange(size: number) {
  query.pageSize = size
  query.page = 1
  load()
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

function formatJson(value: unknown) {
  if (value === null || value === undefined) return '—'
  return JSON.stringify(value, null, 2)
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M1 权限 · 审计日志</h2>
      <span class="page__hint">只读 · 对接 /api/audit-logs</span>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="业务类型">
          <el-select
            v-model="query.bizType"
            placeholder="全部"
            clearable
            style="width: 120px"
          >
            <el-option
              v-for="o in BIZ_TYPE_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="动作">
          <el-select
            v-model="query.action"
            placeholder="全部"
            clearable
            style="width: 140px"
          >
            <el-option
              v-for="o in ACTION_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="操作人">
          <el-input
            v-model="query.keyword"
            placeholder="操作人姓名"
            clearable
            style="width: 160px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>

        <el-form-item label="时间范围">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border stripe style="width: 100%">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="expand-wrap">
              <div class="expand-block">
                <div class="expand-title">变更前</div>
                <pre v-if="row.beforeData !== null && row.beforeData !== undefined" class="expand-json">{{ formatJson(row.beforeData) }}</pre>
                <span v-else class="expand-empty">—</span>
              </div>
              <div class="expand-block">
                <div class="expand-title">变更后</div>
                <pre v-if="row.afterData !== null && row.afterData !== undefined" class="expand-json">{{ formatJson(row.afterData) }}</pre>
                <span v-else class="expand-empty">—</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>

        <el-table-column label="业务类型" width="150">
          <template #default="{ row }">
            <span>{{ BIZ_TYPE_LABELS[row.bizType] || row.bizType }}</span>
            <span v-if="row.bizId" class="biz-id">#{{ row.bizId }}</span>
          </template>
        </el-table-column>

        <el-table-column label="动作" width="120">
          <template #default="{ row }">
            {{ ACTION_LABELS[row.action] || row.action }}
          </template>
        </el-table-column>

        <el-table-column label="操作人" width="140">
          <template #default="{ row }">{{ row.operatorName || '—' }}</template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无审计记录" />
        </template>
      </el-table>

      <div class="pager">
        <el-pagination
          :current-page="query.page"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.page {
  padding: 24px;
  min-height: 100vh;
  box-sizing: border-box;
  background: #f5f7fa;
}

.page__header {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 16px;
}

.page__header h2 {
  margin: 0;
  font-size: 20px;
  color: #303133;
}

.page__hint {
  font-size: 12px;
  color: #909399;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.biz-id {
  margin-left: 4px;
  font-size: 12px;
  color: #909399;
}

.expand-wrap {
  display: flex;
  gap: 16px;
  padding: 4px 8px;
}

.expand-block {
  flex: 1;
  min-width: 0;
}

.expand-title {
  margin-bottom: 6px;
  font-size: 12px;
  color: #909399;
}

.expand-json {
  margin: 0;
  padding: 8px 12px;
  max-height: 200px;
  overflow: auto;
  background: #f5f7fa;
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}

.expand-empty {
  font-size: 12px;
  color: #909399;
}
</style>
