<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  submitQuote,
  type QuoteDetail,
  type RfqItemDetail,
  type SubmitQuoteItemPayload,
  type SubmitQuotePayload,
} from '../api/rfq'
import { formatQty } from '../utils/number'

const props = defineProps<{
  visible: boolean
  rfqId: string
  supplierId: string
  supplierCode: string
  supplierName: string
  hasQuote: boolean
  rfqItems: RfqItemDetail[]
  /** 可选：已存在该供应商报价时用于回填 */
  quote?: QuoteDetail | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

const drawerTitle = computed(() => {
  const supplier = [props.supplierCode, props.supplierName]
    .filter(Boolean)
    .join(' ')
  return supplier ? `录入报价 · ${supplier}` : '录入报价'
})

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
  deliveryDays: string
}

let rowKeySeed = 0
const rows = ref<QuoteFormRow[]>([])
const saving = ref(false)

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

function handleDeliveryInput(row: QuoteFormRow, value: string) {
  row.deliveryDays = String(value ?? '').replace(/\D/g, '')
}

function buildRows() {
  const quoteMap = new Map(
    (props.quote?.items ?? []).map((item) => [item.rfqItemId, item]),
  )
  const quoteDelivery =
    props.quote && props.quote.items.length === 1 && props.quote.deliveryDays !== null
      ? String(props.quote.deliveryDays)
      : ''
  rows.value = props.rfqItems.map((item) => {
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
      deliveryDays: existing ? quoteDelivery : '',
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
    if (row.deliveryDays.trim() !== '' && !/^\d+$/.test(row.deliveryDays.trim())) {
      return `${prefix}交期天数必须是非负整数`
    }
  }
  return null
}

async function handleSubmit() {
  if (saving.value) return
  const error = validateRows()
  if (error) {
    ElMessage.warning(error)
    return
  }
  if (!props.supplierId) return

  const payload: SubmitQuotePayload = {
    supplierId: props.supplierId,
    items: rows.value.map((row) => {
      const item: SubmitQuoteItemPayload = {
        rfqItemId: row.rfqItemId,
        unitPrice: row.unitPrice.trim(),
        taxRate: row.taxRate.trim() || '13',
        isTaxIncluded: row.isTaxIncluded,
      }
      const delivery = row.deliveryDays.trim()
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
  emit('update:visible', value)
}

function handleClose() {
  if (saving.value) return
  emit('update:visible', false)
}

watch(
  () => [props.visible, props.rfqId, props.supplierId] as const,
  ([visible]) => {
    if (visible) buildRows()
  },
  { immediate: true },
)
</script>

<template>
  <el-drawer
    :model-value="visible"
    :title="drawerTitle"
    size="900px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <el-alert
      v-if="hasQuote"
      class="quote-alert"
      type="warning"
      :closable="false"
      title="该供应商已提交过报价，保存将覆盖原报价"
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
            @input="handleUnitPriceInput(row, String($event))"
          />
        </template>
      </el-table-column>
      <el-table-column label="含税" width="65" align="center">
        <template #default="{ row }">
          <el-switch v-model="row.isTaxIncluded" />
        </template>
      </el-table-column>
      <el-table-column label="税率(%)" width="90">
        <template #default="{ row }">
          <el-input
            :model-value="row.taxRate"
            inputmode="decimal"
            placeholder="13"
            @input="handleTaxRateInput(row, String($event))"
          />
        </template>
      </el-table-column>
      <el-table-column label="交期天数" width="90">
        <template #default="{ row }">
          <el-input
            :model-value="row.deliveryDays"
            inputmode="numeric"
            placeholder="选填"
            @input="handleDeliveryInput(row, String($event))"
          />
        </template>
      </el-table-column>
      <el-table-column label="含税小计" width="110" align="right">
        <template #default="{ row }">{{ lineSubtotal(row) }}</template>
      </el-table-column>
    </el-table>

    <div class="quote-totals">
      含税总价 {{ totalIncl }} / 不含税总价 {{ totalExcl }}
    </div>

    <template #footer>
      <el-button :disabled="saving" @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.quote-alert {
  margin-bottom: 12px;
}

.quote-totals {
  margin-top: 12px;
  text-align: right;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
</style>
