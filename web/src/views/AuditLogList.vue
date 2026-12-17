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
  demand: '需求单',
  rfq: '询价单',
  quote: '报价',
  purchase_order: '采购订单',
}

const ACTION_LABELS: Record<string, string> = {
  STATUS_CHANGE: '状态变更',
  CREATE: '新建',
  UPDATE: '修改',
  DELETE: '删除',
}

const ACTION_COLORS: Record<string, string> = {
  CREATE: '#67C23A',
  DELETE: '#F56C6C',
  UPDATE: '#409EFF',
  STATUS_CHANGE: '#E6A23C',
}

function actionColor(action: string): string {
  return ACTION_COLORS[action] ?? '#DCDFE6'
}

const FIELD_LABELS: Record<string, string> = {
  code: '编码',
  name: '名称',
  spec: '规格型号',
  categoryCode: '品类',
  unit: '计量单位',
  taxRate: '税率',
  status: '状态',
  taxNo: '税号',
  bankAccount: '银行账号',
  contactName: '联系人',
  contactPhone: '联系电话',
  qualificationExpire: '资质到期日',
  reason: '变更原因',
}

const FIELD_ORDER = [
  'code',
  'name',
  'spec',
  'categoryCode',
  'unit',
  'taxRate',
  'status',
  'taxNo',
  'bankAccount',
  'contactName',
  'contactPhone',
  'qualificationExpire',
  'reason',
]

const STATUS_LABELS: Record<string, Record<string, string>> = {
  material: { '1': '启用', '0': '停用' },
  supplier: { '1': '合格', '2': '观察', '0': '停用' },
}

const CATEGORY_LABELS: Record<string, string> = {
  IT: 'IT 设备',
  PACK: '包装耗材',
  WARE: '仓储用品',
  MEDIA: '媒体资产',
}

interface DiffRow {
  key: string
  label: string
  before: string
  after: string
  changed: boolean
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

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

function formatValue(field: string, value: unknown, bizType: string): string {
  if (value === null || value === undefined || value === '') return '—'
  if (field === 'status') {
    const map = STATUS_LABELS[bizType]
    const key = String(value)
    return map && key in map ? map[key] : key
  }
  if (field === 'categoryCode') {
    const key = String(value)
    return CATEGORY_LABELS[key] ?? key
  }
  if (field === 'taxRate') return `${String(value)}%`
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function compareFieldKey(a: string, b: string): number {
  const ia = FIELD_ORDER.indexOf(a)
  const ib = FIELD_ORDER.indexOf(b)
  if (ia !== -1 && ib !== -1) return ia - ib
  if (ia !== -1) return -1
  if (ib !== -1) return 1
  return a.localeCompare(b)
}

function diffRows(row: AuditLogItem): DiffRow[] {
  const before = asRecord(row.beforeData)
  const after = asRecord(row.afterData)
  let keys: string[]
  if (row.action === 'CREATE') {
    keys = Object.keys(after)
  } else if (row.action === 'DELETE') {
    keys = Object.keys(before)
  } else {
    keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
  }
  keys = keys.filter((key) => key !== 'reason').sort(compareFieldKey)

  return keys.map((key) => {
    const beforeRaw = before[key]
    const afterRaw = after[key]
    return {
      key,
      label: FIELD_LABELS[key] ?? key,
      before: formatValue(key, beforeRaw, row.bizType),
      after: formatValue(key, afterRaw, row.bizType),
      changed: String(beforeRaw) !== String(afterRaw),
    }
  })
}

function getReason(row: AuditLogItem): string | null {
  const after = asRecord(row.afterData)
  const reason = after.reason
  if (reason === null || reason === undefined || reason === '') return null
  return typeof reason === 'object' ? JSON.stringify(reason) : String(reason)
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
            <div
              class="expand-detail"
              :style="{ borderLeftColor: actionColor(row.action) }"
            >
              <template v-if="diffRows(row).length > 0 || getReason(row)">
                <div v-for="r in diffRows(row)" :key="r.key" class="diff-row">
                  <span class="diff-field">{{ r.label }}</span>
                  <span
                    class="diff-old"
                    :class="{ 'diff-old--empty': r.before === '—' }"
                  >
                    {{ r.before }}
                  </span>
                  <span class="diff-arrow">→</span>
                  <span
                    class="diff-new"
                    :class="{ 'diff-new--empty': r.after === '—' }"
                  >
                    {{ r.after }}
                  </span>
                </div>

                <div v-if="getReason(row)" class="diff-row">
                  <span class="diff-field">变更原因</span>
                  <span class="diff-old diff-old--empty">—</span>
                  <span class="diff-arrow">→</span>
                  <span class="diff-new">{{ getReason(row) }}</span>
                </div>
              </template>
              <div v-else class="diff-empty">无变更明细</div>

              <div class="raw-entry">
                <el-popover placement="left" :width="420" trigger="click">
                  <template #reference>
                    <span class="origin-trigger">原始JSON</span>
                  </template>
                  <div class="origin-block">
                    <div class="origin-title">变更前</div>
                    <pre class="origin-json">{{ formatJson(row.beforeData) }}</pre>
                  </div>
                  <div class="origin-block">
                    <div class="origin-title">变更后</div>
                    <pre class="origin-json">{{ formatJson(row.afterData) }}</pre>
                  </div>
                </el-popover>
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

.expand-detail {
  padding: 14px 16px 14px 20px;
  background: #FAFAFA;
  border-left: 3px solid #DCDFE6;
}

.diff-row {
  display: flex;
  align-items: center;
  line-height: 1.6;
  margin-bottom: 6px;
}

.diff-field {
  flex: 0 0 96px;
  font-size: 13px;
  color: #909399;
}

.diff-old {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #909399;
  text-decoration: line-through;
  text-decoration-color: #DCDFE6;
  word-break: break-all;
}

.diff-old--empty {
  text-decoration: none;
}

.diff-arrow {
  flex: 0 0 auto;
  margin: 0 10px;
  font-size: 13px;
  color: #C0C4CC;
}

.diff-new {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #303133;
  font-weight: 600;
  word-break: break-all;
}

.diff-new--empty {
  font-weight: 400;
  color: #909399;
}

.diff-empty {
  padding: 4px 0;
  font-size: 12px;
  color: #909399;
}

.raw-entry {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}

.origin-trigger {
  font-size: 12px;
  color: #909399;
  cursor: pointer;
  user-select: none;
}

.origin-trigger:hover {
  color: #409EFF;
}

.origin-block + .origin-block {
  margin-top: 12px;
}

.origin-title {
  margin-bottom: 4px;
  font-size: 12px;
  color: #909399;
}

.origin-json {
  margin: 0;
  padding: 8px 10px;
  max-height: 200px;
  overflow: auto;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
