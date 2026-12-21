<script setup lang="ts">
import { ref, watch } from 'vue'
import { fetchOrderDetail, type OrderDetail } from '../api/order'
import { formatQty } from '../utils/number'
import ExpressQueryDrawer from './ExpressQueryDrawer.vue'

const props = defineProps<{
  visible: boolean
  orderId?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const ORDER_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PENDING: '待审',
  TO_PLACE: '待下达',
  PLACED: '已下达',
  PARTIAL: '部分收货',
  DONE: '已完成',
  CLOSED: '已关闭',
  VOID: '已作废',
}

const ORDER_STATUS_TAG_TYPES: Record<string, 'info' | 'warning' | 'primary' | 'success' | 'danger'> = {
  DRAFT: 'info',
  PENDING: 'warning',
  TO_PLACE: 'warning',
  PLACED: 'primary',
  PARTIAL: 'success',
  DONE: 'success',
  CLOSED: 'info',
  VOID: 'danger',
}

const loading = ref(false)
const detail = ref<OrderDetail | null>(null)
const expressVisible = ref(false)
let loadSeq = 0

async function loadDetail() {
  const id = props.orderId
  if (!id) return
  const seq = ++loadSeq
  loading.value = true
  try {
    const data = await fetchOrderDetail(id)
    if (seq !== loadSeq) return
    detail.value = data
  } catch {
    // http.ts 已统一提示
    if (seq === loadSeq) emit('update:visible', false)
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(
  () => [props.visible, props.orderId] as const,
  ([visible]) => {
    if (visible) {
      detail.value = null
      loadDetail()
    } else {
      loadSeq += 1
      loading.value = false
      expressVisible.value = false
    }
  },
  { immediate: true },
)

function handleVisibleChange(value: boolean) {
  emit('update:visible', value)
}

function handleClose() {
  emit('update:visible', false)
}

function openExpress() {
  expressVisible.value = true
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

function formatUnitPrice(value: string) {
  return Number(value).toFixed(4)
}

function formatTaxRate(value: string) {
  return `${formatQty(value)}%`
}

function formatExclTotal(totalAmount: string, taxAmount: string) {
  const diff = Number(totalAmount) - Number(taxAmount)
  return formatMoney(Number.isFinite(diff) ? diff.toFixed(2) : '0.00')
}
</script>

<template>
  <el-drawer
    :model-value="visible"
    title="采购订单详情"
    size="900px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div v-loading="loading" class="detail-body">
      <template v-if="detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="订单号">
            {{ detail.orderNo }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag
              :type="ORDER_STATUS_TAG_TYPES[detail.status] ?? 'info'"
              size="small"
            >
              {{ ORDER_STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来源询价单">
            {{ detail.rfqNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="需求单号">
            {{ detail.demandNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="供应商">
            {{ detail.supplierName }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            {{ detail.createdByName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="预计到货">
            {{ detail.expectedDate || '—' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="section-title">订单明细</div>
        <el-table :data="detail.items" border size="small" style="width: 100%">
          <el-table-column prop="materialName" label="物料名称" width="160" />
          <el-table-column label="规格" width="180">
            <template #default="{ row }">{{ row.spec || '—' }}</template>
          </el-table-column>
          <el-table-column prop="unit" label="单位" width="70" />
          <el-table-column label="数量" width="100" align="right">
            <template #default="{ row }">{{ formatQty(row.quantity) }}</template>
          </el-table-column>
          <el-table-column label="含税单价" width="110" align="right">
            <template #default="{ row }">{{ formatUnitPrice(row.unitPrice) }}</template>
          </el-table-column>
          <el-table-column label="税率" width="90" align="right">
            <template #default="{ row }">{{ formatTaxRate(row.taxRate) }}</template>
          </el-table-column>
          <el-table-column label="行小计" width="110" align="right">
            <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
          </el-table-column>
          <el-table-column label="已收数量" width="100" align="right">
            <template #default="{ row }">{{ formatQty(row.receivedQty) }}</template>
          </el-table-column>
        </el-table>

        <div class="summary">
          <div class="summary__row">
            <span class="summary__label">含税合计</span>
            <span class="summary__value">{{ formatMoney(detail.totalAmount) }}</span>
          </div>
          <div class="summary__row">
            <span class="summary__label">其中税额</span>
            <span class="summary__value">{{ formatMoney(detail.taxAmount) }}</span>
          </div>
          <div class="summary__row">
            <span class="summary__label">不含税合计</span>
            <span class="summary__value">
              {{ formatExclTotal(detail.totalAmount, detail.taxAmount) }}
            </span>
          </div>
        </div>
      </template>
    </div>

    <template #footer>
      <el-button @click="openExpress">查快递</el-button>
      <el-button @click="handleClose">关闭</el-button>
    </template>
  </el-drawer>
  <ExpressQueryDrawer v-model:visible="expressVisible" />
</template>

<style scoped>
.detail-body {
  min-height: 200px;
}

.section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.summary {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.summary__row {
  display: flex;
  gap: 16px;
  font-size: 14px;
  color: #303133;
}

.summary__label {
  color: #909399;
}

.summary__value {
  min-width: 110px;
  text-align: right;
  font-weight: 600;
}
</style>
