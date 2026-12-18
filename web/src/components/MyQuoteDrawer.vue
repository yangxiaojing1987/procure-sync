<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  fetchRfq,
  fetchQuotes,
  submitQuote,
  type QuoteDetail,
  type RfqDetail,
  type SubmitQuoteItemPayload,
  type SubmitQuotePayload,
} from '../api/rfq'
import { getUser } from '../utils/auth'
import { formatQty } from '../utils/number'

const props = defineProps<{
  visible: boolean
  rfqId: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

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

interface QuoteFormRow {
  key: number
  rfqItemId: string
  materialName: string
  spec: string
  quantity: string
  unit: string
  unitPrice: string
  isTaxIncluded: boolean
  taxRate: string
}

let rowKeySeed = 0
const rows = ref<QuoteFormRow[]>([])
const rfq = ref<RfqDetail | null>(null)
const existingQuote = ref<QuoteDetail | null>(null)
const remark = ref('')
const deliveryDays = ref('')
const loading = ref(false)
const saving = ref(false)

const now = ref(Date.now())
let nowTimer: ReturnType<typeof setInterval> | null = null

function clearNowTimer() {
  if (nowTimer !== null) {
    clearInterval(nowTimer)
    nowTimer = null
  }
}

function startNowTimer() {
  clearNowTimer()
  now.value = Date.now()
  nowTimer = setInterval(() => {
    now.value = Date.now()
  }, 30_000)
}

const isExpired = computed(() => {
  const deadline = rfq.value?.deadline
  if (!deadline) return false
  const timestamp = new Date(deadline).getTime()
  return !Number.isNaN(timestamp) && timestamp <= now.value
})

const expiredAlert = computed<string | null>(() => {
  if (!isExpired.value) return null
  if (rfq.value?.status === 'QUOTING') {
    return '已过报价截止时间，不能再提交或修改'
  }
  if (rfq.value?.status === 'CLOSED') {
    return '已过报价截止时间，该询价单已关闭'
  }
  return null
})

const isReadonly = computed(
  () => rfq.value?.status !== 'QUOTING' || isExpired.value,
)

function trimDecimal(value: string): string {
  if (!value.includes('.')) return value
  return value.replace(/0+$/, '').replace(/\.$/, '')
}

function sanitizeDecimal(value: string, scale: number): string {
  let text = String(value ?? '').replace(/[^\d.]/g, '')
  const firstDot = text.indexOf('.')
  if (firstDot !== -1) {
    text =
      text.slice(0, firstDot + 1) +
      text.slice(firstDot + 1).replace(/\./g, '')
  }
  if (text.startsWith('.')) text = `0${text}`
  const dot = text.indexOf('.')
  if (dot !== -1) text = text.slice(0, dot + 1 + scale)
  return text
}

function handleUnitPriceInput(row: QuoteFormRow, value: string) {
  row.unitPrice = sanitizeDecimal(value, 4)
}

function handleTaxRateInput(row: QuoteFormRow, value: string) {
  row.taxRate = sanitizeDecimal(value, 2)
}

function handleDeliveryInput(value: string) {
  deliveryDays.value = String(value ?? '').replace(/\D/g, '')
}

function buildRows(rfqDetail: RfqDetail, quote: QuoteDetail | null) {
  const quoteMap = new Map(
    (quote?.items ?? []).map((item) => [item.rfqItemId, item]),
  )
  rows.value = rfqDetail.items.map((item) => {
    const existing = quoteMap.get(item.id)
    return {
      key: ++rowKeySeed,
      rfqItemId: item.id,
      materialName: item.materialName,
      spec: item.spec ?? '',
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: existing ? trimDecimal(existing.unitPrice) : '',
      isTaxIncluded: existing ? existing.isTaxIncluded : true,
      taxRate: existing ? trimDecimal(existing.taxRate) : '13',
    }
  })
}

function effectiveTaxRate(row: QuoteFormRow): number {
  const raw = row.taxRate.trim()
  if (raw === '') return 13
  const value = Number(raw)
  return Number.isFinite(value) ? value : 13
}

/** 含税 / 不含税行金额（口径与后端一致） */
function rowAmounts(row: QuoteFormRow): { incl: number; excl: number } {
  const price = Number(row.unitPrice)
  const quantity = Number(row.quantity)
  const taxRate = effectiveTaxRate(row)
  if (
    !Number.isFinite(price) ||
    !Number.isFinite(quantity) ||
    price <= 0 ||
    quantity <= 0
  ) {
    return { incl: 0, excl: 0 }
  }
  const factor = 1 + taxRate / 100
  if (row.isTaxIncluded) {
    return { incl: price * quantity, excl: (price / factor) * quantity }
  }
  return { incl: price * factor * quantity, excl: price * quantity }
}

function lineSubtotal(row: QuoteFormRow): string {
  return rowAmounts(row).incl.toFixed(2)
}

const totalIncl = computed(() =>
  rows.value
    .reduce((sum, row) => sum + rowAmounts(row).incl, 0)
    .toFixed(2),
)

const totalExcl = computed(() =>
  rows.value
    .reduce((sum, row) => sum + rowAmounts(row).excl, 0)
    .toFixed(2),
)

function validateRows(): string | null {
  if (rows.value.length === 0) return '没有可报价的询价明细'
  for (let i = 0; i < rows.value.length; i++) {
    const row = rows.value[i]
    const prefix = `第 ${i + 1} 行：`
    if (
      !row.unitPrice.trim() ||
      !/^\d{1,14}(?:\.\d{1,4})?$/.test(row.unitPrice.trim()) ||
      Number(row.unitPrice) <= 0
    ) {
      return `${prefix}单价必须大于 0，且最多 4 位小数`
    }
    const taxRate = row.taxRate.trim() === '' ? '13' : row.taxRate.trim()
    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(taxRate)) {
      return `${prefix}税率格式不正确，应为最多两位小数的数字`
    }
  }
  const delivery = deliveryDays.value.trim()
  if (delivery !== '' && (!/^\d+$/.test(delivery) || Number(delivery) < 0)) {
    return '交货期必须是非负整数'
  }
  return null
}

async function loadDetail() {
  if (!props.rfqId) return
  loading.value = true
  rfq.value = null
  existingQuote.value = null
  rows.value = []
  remark.value = ''
  deliveryDays.value = ''
  try {
    const [rfqDetail, quoteList] = await Promise.all([
      fetchRfq(props.rfqId),
      fetchQuotes(props.rfqId, true),
    ])
    const supplierId = getUser()?.supplierId ?? ''
    const ownQuote =
      quoteList.items.find((quote) => quote.supplierId === supplierId) ?? null
    rfq.value = rfqDetail
    existingQuote.value = ownQuote
    remark.value = ownQuote?.remark ?? ''
    deliveryDays.value =
      ownQuote?.deliveryDays !== null && ownQuote?.deliveryDays !== undefined
        ? String(ownQuote.deliveryDays)
        : ''
    buildRows(rfqDetail, ownQuote)
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  if (saving.value || isReadonly.value) return
  const error = validateRows()
  if (error) {
    ElMessage.warning(error)
    return
  }
  const supplierId = getUser()?.supplierId
  if (!supplierId) {
    ElMessage.warning('当前账号未绑定供应商')
    return
  }

  const delivery = deliveryDays.value.trim()
  const payload: SubmitQuotePayload = {
    supplierId,
    remark: remark.value.trim(),
    items: rows.value.map((row) => {
      const item: SubmitQuoteItemPayload = {
        rfqItemId: row.rfqItemId,
        unitPrice: row.unitPrice.trim(),
        taxRate: row.taxRate.trim() || '13',
        isTaxIncluded: row.isTaxIncluded,
      }
      if (delivery !== '') item.deliveryDays = Number(delivery)
      return item
    }),
  }

  saving.value = true
  try {
    await submitQuote(props.rfqId, payload)
    ElMessage.success('报价已保存')
    emit('saved')
    emit('update:visible', false)
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    saving.value = false
  }
}

function handleVisibleChange(value: boolean) {
  if (saving.value && !value) return
  if (!value) clearNowTimer()
  emit('update:visible', value)
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

watch(
  () => [props.visible, props.rfqId] as const,
  ([visible, rfqId]) => {
    if (visible && rfqId) {
      startNowTimer()
      void loadDetail()
    } else {
      clearNowTimer()
    }
  },
  { immediate: true },
)
onUnmounted(clearNowTimer)
</script>

<template>
  <el-drawer
    :model-value="visible"
    title="我的报价"
    size="900px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div v-loading="loading" class="quote-drawer__body">
      <div v-if="rfq" class="quote-info">
        <div class="quote-info__item">
          <span class="quote-info__label">询价单号：</span>{{ rfq.rfqNo }}
        </div>
        <div class="quote-info__item">
          <span class="quote-info__label">需求标题：</span>{{ rfq.demandTitle }}
        </div>
        <div class="quote-info__item">
          <span class="quote-info__label">截止时间：</span>
          {{ formatDateTime(rfq.deadline) }}
        </div>
        <template v-if="existingQuote">
          <div class="quote-info__item">
            <span class="quote-info__label">报价状态：</span>
            <el-tag
              :type="quoteStatusMeta(existingQuote.status)?.tagType ?? 'info'"
              size="small"
            >
              {{ quoteStatusMeta(existingQuote.status)?.label ?? existingQuote.status }}
            </el-tag>
          </div>
          <div class="quote-info__item">
            <span class="quote-info__label">上次提交：</span>
            {{ formatDateTime(existingQuote.submittedAt) }}
          </div>
          <div class="quote-info__item">
            <span class="quote-info__label">报价合计：</span>
            {{ existingQuote.totalIncl }}
          </div>
        </template>
      </div>

      <el-alert
        v-if="rfq && isReadonly"
        class="quote-alert"
        :type="expiredAlert ? 'warning' : 'info'"
        :closable="false"
        :title="expiredAlert ?? '当前状态不可报价'"
      />

      <el-table :data="rows" row-key="key" border size="small" style="width: 100%">
        <el-table-column prop="materialName" label="物料名称" min-width="110" />
        <el-table-column label="规格" min-width="100">
          <template #default="{ row }">{{ row.spec || '—' }}</template>
        </el-table-column>
        <el-table-column label="数量" width="75">
          <template #default="{ row }">{{ formatQty(row.quantity) }}</template>
        </el-table-column>
        <el-table-column prop="unit" label="单位" width="60" />
        <el-table-column label="单价" width="100">
          <template #default="{ row }">
            <el-input
              :model-value="row.unitPrice"
              inputmode="decimal"
              placeholder="0"
              :disabled="isReadonly || loading"
              @input="handleUnitPriceInput(row, String($event))"
            />
          </template>
        </el-table-column>
        <el-table-column label="税率(%)" width="90">
          <template #default="{ row }">
            <el-input
              :model-value="row.taxRate"
              inputmode="decimal"
              placeholder="13"
              :disabled="isReadonly || loading"
              @input="handleTaxRateInput(row, String($event))"
            />
          </template>
        </el-table-column>
        <el-table-column label="含税/不含税" width="130" align="center">
          <template #default="{ row }">
            <div class="tax-cell">
              <el-switch v-model="row.isTaxIncluded" :disabled="isReadonly || loading" />
              <span class="tax-cell__text">{{ row.isTaxIncluded ? '含税' : '不含税' }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="行金额" width="110" align="right">
          <template #default="{ row }">{{ lineSubtotal(row) }}</template>
        </el-table-column>
      </el-table>

      <div class="quote-totals">
        含税总价 {{ totalIncl }} / 不含税总价 {{ totalExcl }}
      </div>
    </div>

    <template #footer>
      <div class="quote-footer">
        <div class="quote-footer__fields">
          <div class="quote-field quote-field--remark">
            <span class="quote-field__label">备注</span>
            <el-input
              v-model="remark"
              type="textarea"
              :rows="2"
              :maxlength="500"
              show-word-limit
              placeholder="选填"
              :disabled="isReadonly || loading"
            />
          </div>
          <div class="quote-field quote-field--delivery">
            <span class="quote-field__label">交货期（天）</span>
            <el-input
              :model-value="deliveryDays"
              inputmode="numeric"
              placeholder="选填"
              :disabled="isReadonly || loading"
              @input="handleDeliveryInput(String($event))"
            />
          </div>
        </div>
        <div class="quote-footer__actions">
          <el-button
            type="primary"
            :loading="saving"
            :disabled="isReadonly || loading || saving"
            @click="handleSubmit"
          >
            提交报价
          </el-button>
        </div>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.quote-drawer__body {
  min-height: 200px;
}

.quote-info {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 16px;
  margin-bottom: 12px;
  font-size: 13px;
  color: #303133;
}

.quote-info__item {
  display: flex;
  align-items: center;
  min-width: 0;
}

.quote-info__label {
  color: #909399;
  white-space: nowrap;
}

.quote-alert {
  margin-bottom: 12px;
}

.tax-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.tax-cell__text {
  font-size: 12px;
  line-height: 18px;
  color: #606266;
}

.quote-totals {
  margin-top: 12px;
  text-align: right;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.quote-footer {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.quote-footer__fields {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.quote-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.quote-field--remark {
  flex: 1;
  min-width: 0;
}

.quote-field--delivery {
  width: 160px;
  flex: none;
}

.quote-field__label {
  font-size: 12px;
  color: #606266;
}

.quote-footer__actions {
  display: flex;
  justify-content: flex-end;
}
</style>
