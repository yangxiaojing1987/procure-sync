<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import {
  fetchOrders,
  type OrderListItem,
  type OrderQuery,
} from '../api/order'
import { fetchSuppliers, type SupplierItem } from '../api/supplier'
import OrderDetailDrawer from '../components/OrderDetailDrawer.vue'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'PENDING', label: '待审', tagType: 'warning' as const },
  { value: 'TO_PLACE', label: '待下达', tagType: 'warning' as const },
  { value: 'PLACED', label: '已下达', tagType: 'primary' as const },
  { value: 'PARTIAL', label: '部分收货', tagType: 'success' as const },
  { value: 'DONE', label: '已完成', tagType: 'success' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'VOID', label: '已作废', tagType: 'danger' as const },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const loading = ref(true)
const rows = ref<OrderListItem[]>([])
const total = ref(0)

const supplierOptions = ref<SupplierItem[]>([])

const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  status: '',
  supplierId: '',
  dateRange: null as [string, string] | null,
})

async function load() {
  loading.value = true
  try {
    const params: OrderQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    if (query.status) params.status = query.status
    if (query.supplierId) params.supplierId = query.supplierId
    if (query.dateRange && query.dateRange.length === 2) {
      params.dateFrom = query.dateRange[0]
      params.dateTo = query.dateRange[1]
    }

    const res = await fetchOrders(params)
    rows.value = res.items
    total.value = res.total
  } finally {
    loading.value = false
  }
}

async function loadSuppliers() {
  try {
    const res = await fetchSuppliers({ page: 1, pageSize: 100 })
    supplierOptions.value = res.items
  } catch {
    // http.ts 已统一提示
  }
}

function handleSearch() {
  query.page = 1
  load()
}

function handleReset() {
  query.keyword = ''
  query.status = ''
  query.supplierId = ''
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

const detailVisible = ref(false)
const detailOrderId = ref<string | undefined>(undefined)

function openDetail(row: OrderListItem) {
  detailOrderId.value = row.id
  detailVisible.value = true
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function formatMoney(value: string | null | undefined) {
  if (value === null || value === undefined) return '—'
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

onMounted(() => {
  load()
  loadSuppliers()
})
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M5 采购订单 · 采购订单</h2>
      <span class="page__hint">Vue3 + Element Plus + TypeScript · 对接 /api/orders</span>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="订单号，如 DD3002"
            clearable
            maxlength="32"
            style="width: 200px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>

        <el-form-item label="状态">
          <el-select
            v-model="query.status"
            placeholder="全部"
            clearable
            style="width: 130px"
          >
            <el-option
              v-for="o in STATUS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="供应商">
          <el-select
            v-model="query.supplierId"
            placeholder="全部"
            filterable
            clearable
            style="width: 220px"
          >
            <el-option
              v-for="s in supplierOptions"
              :key="s.id"
              :label="`${s.code} ${s.name}`"
              :value="s.id"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="创建日期">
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

      <el-table
        v-loading="loading"
        element-loading-text="加载中..."
        :data="rows"
        border
        stripe
        empty-text="暂无采购订单，请先在询价比价页对已中标的询价单生成订单"
        style="width: 100%"
      >
        <el-table-column label="订单号" width="120" fixed="left">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">
              {{ row.orderNo }}
            </el-button>
          </template>
        </el-table-column>

        <el-table-column label="来源询价单" width="120">
          <template #default="{ row }">{{ row.rfqNo || '—' }}</template>
        </el-table-column>

        <el-table-column label="需求单号" width="110">
          <template #default="{ row }">{{ row.demandNo || '—' }}</template>
        </el-table-column>

        <el-table-column
          prop="supplierName"
          label="供应商"
          width="220"
          show-overflow-tooltip
        />

        <el-table-column label="含税金额" width="130" align="right">
          <template #default="{ row }">{{ formatMoney(row.totalAmount) }}</template>
        </el-table-column>

        <el-table-column label="税额" width="110" align="right">
          <template #default="{ row }">{{ formatMoney(row.taxAmount) }}</template>
        </el-table-column>

        <el-table-column label="明细条数" width="100" align="center">
          <template #default="{ row }">{{ row.itemCount }} 条</template>
        </el-table-column>

        <el-table-column label="预计到货" width="120">
          <template #default="{ row }">{{ row.expectedDate || '—' }}</template>
        </el-table-column>

        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status)?.tagType ?? 'info'" size="small">
              {{ statusMeta(row.status)?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="创建人" width="110">
          <template #default="{ row }">{{ row.createdByName || '—' }}</template>
        </el-table-column>

        <el-table-column label="创建时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>

        <el-table-column label="操作" width="90" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">
              查看
            </el-button>
          </template>
        </el-table-column>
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

    <OrderDetailDrawer
      v-model:visible="detailVisible"
      :order-id="detailOrderId"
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
</style>
