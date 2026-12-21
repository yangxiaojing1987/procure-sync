<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import {
  awardRfq,
  fetchCompare,
  fetchQuotes,
  type AwardRfqPayload,
  type CompareLine,
  type CompareResult,
  type CompareSupplier,
  type QuoteDetail,
} from '../api/rfq'
import { createOrder, fetchOrders } from '../api/order'
import { formatQty } from '../utils/number'
import { can } from '../utils/permission'

const route = useRoute()
const router = useRouter()

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'QUOTING', label: '询价中', tagType: 'warning' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'AWARDED', label: '已中标', tagType: 'success' as const },
  { value: 'VOID', label: '已作废', tagType: 'danger' as const },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const rfqId = computed(() => String(route.params.id ?? ''))

const loading = ref(true)
const loadError = ref<string | null>(null)
const compare = ref<CompareResult | null>(null)
const quotes = ref<QuoteDetail[]>([])
const awarding = ref<string | null>(null)
const expectedDate = ref('')
const orderDialogVisible = ref(false)
const orderGenerated = ref(false)
const creatingOrder = ref(false)

const awardedSupplier = computed(
  () => compare.value?.suppliers.find((s) => s.awarded) ?? null,
)

let loadSeq = 0

/** 三个接口并行请求，合并 compare、quotes 与订单是否已生成 */
async function loadData() {
  const id = rfqId.value
  if (!id) return
  const seq = ++loadSeq
  loading.value = true
  try {
    const [compareData, quotesData, ordersData] = await Promise.all([
      fetchCompare(id),
      fetchQuotes(id, true),
      fetchOrders({ rfqId: id, page: 1, pageSize: 1 }),
    ])
    if (seq !== loadSeq) return
    compare.value = compareData
    quotes.value = quotesData.items
    orderGenerated.value = ordersData.total > 0
    loadError.value = null
  } catch {
    // http.ts 已统一弹出错误提示；失败不清空已有数据
    if (seq !== loadSeq) return
    if (!compare.value) {
      loadError.value = '比价数据加载失败，请确认询价单是否存在'
    }
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(
  rfqId,
  () => {
    compare.value = null
    quotes.value = []
    loadError.value = null
    orderGenerated.value = false
    expectedDate.value = ''
    loadData()
  },
  { immediate: true },
)

/**
 * 矩阵数据合并：用 (supplierId, rfqItemId) 建索引，
 * 单元格金额取 quotes 里对应报价明细的 lineTotalIncl
 */
const quoteCellIndex = computed(() => {
  const map = new Map<string, string>()
  for (const quote of quotes.value) {
    for (const item of quote.items) {
      map.set(`${quote.supplierId}:${item.rfqItemId}`, item.lineTotalIncl)
    }
  }
  return map
})

function getCellAmount(supplierId: string, rfqItemId: string): string | null {
  return quoteCellIndex.value.get(`${supplierId}:${rfqItemId}`) ?? null
}

function isBestCell(supplierId: string, line: CompareLine): boolean {
  if (line.bestPrice === null || line.bestPrice === undefined) return false
  const cell = getCellAmount(supplierId, line.rfqItemId)
  if (cell === null) return false
  return Number(cell) === Number(line.bestPrice)
}

function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatDelivery(days: number | null): string {
  return days === null || days === undefined ? '—' : `${days} 天`
}

function supplierShortName(name: string): string {
  if (name.includes('华创')) return '华创'
  if (name.includes('云启')) return '云启'
  if (name.includes('恒信')) return '恒信'
  return name.slice(0, 2)
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function headerCellStyle({
  column,
}: {
  column: { columnKey?: string | number }
}): Record<string, string> {
  const key = String(column.columnKey ?? '')
  if (key.startsWith('supplier-')) {
    const supplierId = key.slice('supplier-'.length)
    const supplier = compare.value?.suppliers.find(
      (s) => s.supplierId === supplierId,
    )
    if (supplier?.isBest) {
      return { background: 'var(--el-color-primary-light-9)' }
    }
  }
  return {}
}

function getSummary({
  columns,
}: {
  columns: Array<{ columnKey?: string | number }>
}): string[] {
  return columns.map((column, index) => {
    if (index === 0) return '合计'
    const key = String(column.columnKey ?? '')
    if (key.startsWith('supplier-')) {
      const supplierId = key.slice('supplier-'.length)
      const supplier = compare.value?.suppliers.find(
        (s) => s.supplierId === supplierId,
      )
      return supplier ? formatMoney(supplier.totalIncl) : ''
    }
    return ''
  })
}

function goBack() {
  router.push('/rfqs')
}

function showAwardCards(): boolean {
  const result = compare.value
  if (!result) return false
  return (
    (result.rfq.status === 'QUOTING' && result.suppliers.length > 0) ||
    (result.rfq.status === 'AWARDED' && result.suppliers.length > 0)
  )
}

function emptyHint(): string {
  const status = compare.value?.rfq.status
  if (status === 'DRAFT') return '询价单尚未发布，暂时没有报价'
  if (status === 'CLOSED') return '询价单已关闭，仅供查看'
  if (status === 'VOID') return '询价单已作废'
  return '暂无供应商报价'
}

async function handleAward(supplier: CompareSupplier) {
  if (!compare.value || awarding.value) return
  const id = compare.value.rfq.id

  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      '请输入定标理由（可留空）',
      `定标给「${supplier.supplierName}」`,
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        inputPlaceholder: '定标理由（可空）',
        inputValidator: () => true,
      },
    )
    reason = (result.value ?? '').trim()
  } catch {
    return
  }

  awarding.value = supplier.supplierId
  try {
    const payload: AwardRfqPayload = { supplierId: supplier.supplierId }
    if (reason) payload.reason = reason
    await awardRfq(id, payload)
    ElMessage.success('定标成功')
    await loadData()
  } catch {
    // http.ts 已统一弹出错误提示，不清空现有数据
  } finally {
    awarding.value = null
  }
}

function openOrderDialog() {
  if (!compare.value || creatingOrder.value || orderGenerated.value) return
  if (!awardedSupplier.value) return
  expectedDate.value = ''
  orderDialogVisible.value = true
}

async function submitOrder() {
  if (!compare.value || creatingOrder.value) return
  const rfq = compare.value.rfq
  creatingOrder.value = true
  try {
    const payload: { rfqId: string; expectedDate?: string } = {
      rfqId: rfq.id,
    }
    if (expectedDate.value) payload.expectedDate = expectedDate.value
    const res = await createOrder(payload)
    ElMessage.success(`已生成订单 ${res.orderNo}`)
    orderGenerated.value = true
    orderDialogVisible.value = false
    router.push('/orders')
  } catch (err) {
    const error = err as {
      message?: string
      response?: { data?: { code?: string; message?: string } }
    }
    const code = error?.response?.data?.code
    const message =
      error?.response?.data?.message || error?.message || '生成订单失败'
    ElMessage.error(message)
    if (code === 'DATA5004') {
      orderGenerated.value = true
    }
  } finally {
    creatingOrder.value = false
  }
}
</script>

<template>
  <div class="page">
    <div class="page__header">
      <el-button @click="goBack">返回</el-button>
      <h2>比价{{ compare ? ` · ${compare.rfq.rfqNo}` : '' }}</h2>
      <template v-if="compare">
        <span class="page__hint">
          需求单：{{ compare.rfq.demandNo }} {{ compare.rfq.demandTitle }}
        </span>
        <span class="page__hint">
          截止时间：{{ formatDateTime(compare.rfq.deadline) }}
        </span>
        <el-tag
          :type="statusMeta(compare.rfq.status)?.tagType ?? 'info'"
          size="small"
        >
          {{ statusMeta(compare.rfq.status)?.label ?? compare.rfq.status }}
        </el-tag>
        <el-button
          v-if="compare.rfq.status === 'AWARDED' && can('po:create')"
          type="primary"
          :disabled="orderGenerated || creatingOrder"
          @click="openOrderDialog"
        >
          {{ orderGenerated ? '已生成订单' : '生成订单' }}
        </el-button>
      </template>
    </div>

    <el-card v-if="loadError && !compare" shadow="never">
      <div class="compare-error">
        <el-empty :description="loadError" />
        <el-button type="primary" @click="goBack">返回列表</el-button>
      </div>
    </el-card>

    <template v-else-if="compare">
      <el-card v-loading="loading" shadow="never">
        <el-table
          :data="compare.lines"
          row-key="rfqItemId"
          border
          :show-summary="compare.suppliers.length > 0"
          :summary-method="getSummary"
          :header-cell-style="headerCellStyle"
          style="width: 100%"
        >
          <el-table-column label="物料名称" width="112">
            <template #default="{ row }">
              <el-tooltip :content="row.materialName" placement="top">
                <div class="material-name">{{ row.materialName }}</div>
              </el-tooltip>
              <el-tooltip v-if="row.spec" :content="row.spec" placement="top">
                <div class="material-spec">{{ row.spec }}</div>
              </el-tooltip>
            </template>
          </el-table-column>

          <el-table-column label="数量" width="70">
            <template #default="{ row }">
              <span class="qty-cell">
                {{ formatQty(row.quantity) }} {{ row.unit }}
              </span>
            </template>
          </el-table-column>

          <el-table-column
            v-for="s in compare.suppliers"
            :key="s.supplierId"
            :column-key="`supplier-${s.supplierId}`"
            min-width="129"
            align="right"
          >
            <template #header>
              <div class="sup-head">
                <div class="sup-head__name" :title="s.supplierName">
                  {{ supplierShortName(s.supplierName) }}
                </div>
                <div class="sup-head__line">
                  含税 ¥{{ formatMoney(s.totalIncl) }}
                </div>
                <div class="sup-head__line">
                  不含税 ¥{{ formatMoney(s.totalExcl) }}
                </div>
                <div class="sup-head__line">
                  交期 {{ formatDelivery(s.deliveryDays) }}
                </div>
                <div class="sup-head__line">第 {{ s.rank }} 名</div>
              </div>
            </template>
            <template #default="{ row }">
              <span
                class="matrix-cell"
                :class="{
                  'matrix-cell--best': isBestCell(s.supplierId, row),
                }"
              >
                {{ formatMoney(getCellAmount(s.supplierId, row.rfqItemId)) }}
              </span>
            </template>
          </el-table-column>

          <el-table-column label="最低价" width="90" align="right">
            <template #default="{ row }">
              <span class="best-price">{{ formatMoney(row.bestPrice) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </el-card>

      <el-card class="award-section" shadow="never">
        <div class="section-title">定标</div>

        <div v-if="showAwardCards()" class="award-cards">
          <el-card
            v-for="s in compare.suppliers"
            :key="s.supplierId"
            class="award-card"
            :class="{ 'award-card--winner': s.awarded }"
            shadow="hover"
          >
            <el-tag v-if="s.awarded" class="award-badge" type="success">
              已中标
            </el-tag>
            <div class="award-name">{{ s.supplierName }}</div>
            <div class="award-total">含税 ¥{{ formatMoney(s.totalIncl) }}</div>
            <div class="award-sub">
              不含税 ¥{{ formatMoney(s.totalExcl) }} · 交期
              {{ formatDelivery(s.deliveryDays) }} · 第 {{ s.rank }} 名
            </div>
            <div
              v-if="compare.rfq.status === 'QUOTING' && !s.awarded && can('rfq:award')"
              class="award-actions"
            >
              <el-button
                type="primary"
                size="small"
                :loading="awarding === s.supplierId"
                :disabled="awarding !== null"
                @click="handleAward(s)"
              >
                定标
              </el-button>
            </div>
          </el-card>
        </div>
        <div v-else class="empty-hint">{{ emptyHint() }}</div>
      </el-card>
    </template>
  </div>
  <el-dialog
    v-model="orderDialogVisible"
    title="生成采购订单"
    width="420px"
    :close-on-click-modal="false"
  >
    <template v-if="awardedSupplier">
      <div>中标供应商：{{ awardedSupplier.supplierName }}</div>
      <div>含税合计：¥{{ formatMoney(awardedSupplier.totalIncl) }}</div>
      <div>明细条数：{{ compare?.lines.length ?? 0 }} 条</div>
      <div style="margin-top: 12px">
        <div style="margin-bottom: 6px; color: #606266; font-size: 13px">
          预计到货日期
        </div>
        <el-date-picker
          v-model="expectedDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="留空则取需求单的需求日期"
          style="width: 100%"
        />
      </div>
    </template>
    <template #footer>
      <el-button @click="orderDialogVisible = false">取消</el-button>
      <el-button type="primary" :loading="creatingOrder" @click="submitOrder">
        生成订单
      </el-button>
    </template>
  </el-dialog>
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
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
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

.compare-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px 0;
}

.material-name {
  overflow: hidden;
  font-size: 13px;
  color: #303133;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.material-spec {
  display: -webkit-box;
  overflow: hidden;
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  text-overflow: clip;
  white-space: normal;
  word-break: break-word;
}

.best-price {
  white-space: nowrap;
}

.qty-cell {
  white-space: nowrap;
}

.sup-head__name {
  overflow: hidden;
  font-weight: 600;
  color: #303133;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sup-head__line {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
  line-height: 1.5;
  white-space: nowrap;
}

.matrix-cell--best {
  display: inline-block;
  padding: 2px 6px;
  background: var(--el-color-success-light-9);
  border-radius: 3px;
  font-weight: 600;
  color: #303133;
}

.award-section {
  margin-top: 16px;
}

.section-title {
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.award-cards {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.award-card {
  position: relative;
  flex: 1;
  min-width: 220px;
}

.award-card--winner {
  border-color: var(--el-color-success);
}

.award-badge {
  position: absolute;
  top: 10px;
  right: 10px;
}

.award-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.award-total {
  margin: 8px 0 4px;
  font-size: 22px;
  font-weight: 600;
  color: #303133;
}

.award-sub {
  font-size: 12px;
  color: #909399;
}

.award-actions {
  margin-top: 12px;
  text-align: right;
}

.empty-hint {
  font-size: 13px;
  color: #909399;
}
</style>
