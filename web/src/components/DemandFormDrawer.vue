<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  createDemand,
  fetchDemand,
  updateDemand,
  type DemandItemPayload,
  type DemandPayload,
} from '../api/demand'
import { fetchMaterials, type MaterialItem } from '../api/material'
import { fetchDemandDraft, type DemandDraftResponse } from '../api/ai'
import { formatQty } from '../utils/number'

const props = defineProps<{
  visible: boolean
  mode: 'create' | 'edit' | 'view' | 'copy'
  demandId?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

interface DemandFormRow {
  /** 仅本地表格行 key，提交时剔除 */
  key: number
  materialId: string | undefined
  materialName: string
  spec: string
  quantity: string
  unit: string
  estPrice: string
}

interface DemandFormState {
  title: string
  needDate: string
  remark: string
  items: DemandFormRow[]
}

let rowKeySeed = 0

function createRow(data?: Partial<DemandFormRow>): DemandFormRow {
  return {
    key: ++rowKeySeed,
    materialId: undefined,
    materialName: '',
    spec: '',
    quantity: '',
    unit: '',
    estPrice: '',
    ...data,
  }
}

const formRef = ref<FormInstance>()
const form = reactive<DemandFormState>({
  title: '',
  needDate: '',
  remark: '',
  items: [createRow()],
})

const saving = ref(false)
const aiText = ref('')
const aiLoading = ref(false)
const draftDateHint = ref('')
const degradedHint = ref('')
const unmatchedRowKeys = ref<Set<number>>(new Set())
const aiBlockVisible = computed(() => props.mode === 'create')

const DEGRADED_TEXT: Record<string, string> = {
  disabled: 'AI 已关闭，本次为规则匹配结果',
  no_key: '未配置 AI 密钥，本次为规则匹配结果',
  timeout: 'AI 响应超时，本次为规则匹配结果',
  invalid_output: 'AI 返回结果不可用，本次为规则匹配结果',
  error: 'AI 调用失败，本次为规则匹配结果',
}

async function handleAiDraft() {
  if (aiLoading.value || saving.value) return
  const text = aiText.value.trim()
  if (!text) {
    ElMessage.warning('请先输入一句话需求')
    return
  }
  aiLoading.value = true
  try {
    const res = await fetchDemandDraft(text)
    await applyDraft(res)
  } catch {
    // http.ts 已统一提示
  } finally {
    aiLoading.value = false
  }
}

async function applyDraft(res: DemandDraftResponse) {
  if (res.items.length === 0) {
    ElMessage.warning('没有识别出物料，请手动填写')
    return
  }
  const dirty = form.items.some(
    (row) => row.materialId !== undefined || row.materialName.trim() !== '' || row.quantity.trim() !== '',
  )
  if (dirty) {
    try {
      await ElMessageBox.confirm(
        `将用识别出的 ${res.items.length} 行替换当前明细，继续？`,
        '替换明细',
        { type: 'warning' },
      )
    } catch {
      return
    }
  }
  if (!form.title.trim() && res.title) form.title = res.title
  if (!form.remark.trim() && res.remark) form.remark = res.remark
  draftDateHint.value = res.needDateHint ?? ''

  const nextUnmatched = new Set<number>()
  const nextRows = res.items.map((item) => {
    const row = createRow({
      materialId: item.materialId ?? undefined,
      materialName: item.materialName,
      spec: item.spec ?? '',
      quantity: item.quantity === null ? '' : String(item.quantity),
      unit: item.unit ?? '',
    })
    if (item.materialId) {
      ensureSelectedOption(item.materialId, item.materialName, item.spec)
    } else {
      nextUnmatched.add(row.key)
    }
    return row
  })
  form.items = nextRows
  unmatchedRowKeys.value = nextUnmatched
  degradedHint.value = res.degraded
    ? (DEGRADED_TEXT[res.reason ?? ''] ?? '本次为规则匹配结果')
    : ''
  if (nextUnmatched.size > 0) {
    ElMessage.warning(
      `已填入 ${nextRows.length} 行，其中 ${nextUnmatched.size} 行未匹配到物料，请手动选择`,
    )
  } else {
    ElMessage.success(`已填入 ${nextRows.length} 行`)
  }
}

const detailLoading = ref(false)
const isView = computed(() => props.mode === 'view')
const drawerTitle = computed(() => {
  if (props.mode === 'create') return '新建需求单'
  if (props.mode === 'edit') return '编辑需求单'
  if (props.mode === 'copy') return '复制需求单'
  return '需求单详情'
})

const rules: FormRules = {
  title: [
    { required: true, whitespace: true, message: '请输入单据标题', trigger: 'blur' },
    { max: 128, message: '标题长度不能超过 128', trigger: 'blur' },
  ],
  remark: [
    { max: 500, message: '用途说明长度不能超过 500', trigger: 'blur' },
  ],
}

// ---------- 物料远程搜索 ----------
const materialOptions = ref<MaterialItem[]>([])
const materialLoading = ref(false)
let searchSeq = 0

function materialOptionLabel(material: MaterialItem) {
  return [material.code, material.name, material.spec]
    .filter((part) => part !== null && part !== undefined && part !== '')
    .join(' ')
}

function ensureSelectedOption(
  materialId: string,
  materialName: string,
  spec: string | null,
) {
  if (materialOptions.value.some((m) => m.id === materialId)) return
  materialOptions.value = [
    ...materialOptions.value,
    {
      id: materialId,
      code: '',
      name: materialName,
      spec,
      categoryCode: '',
      unit: '',
      taxRate: '',
      status: 1,
      createdAt: '',
      updatedAt: '',
    },
  ]
}

async function searchMaterials(keyword = '') {
  const seq = ++searchSeq
  materialLoading.value = true
  try {
    const kw = keyword.trim()
    const res = await fetchMaterials({
      keyword: kw || undefined,
      page: 1,
      pageSize: 20,
    })
    if (seq !== searchSeq) return
    // 保留已选物料的 option，避免搜索后下拉选项里找不到当前值
    const selected = new Map<string, MaterialItem>()
    for (const row of form.items) {
      if (!row.materialId) continue
      const existing = materialOptions.value.find((m) => m.id === row.materialId)
      if (existing) selected.set(existing.id, existing)
    }
    const merged = new Map<string, MaterialItem>()
    for (const item of res.items) merged.set(item.id, item)
    for (const [id, item] of selected) {
      if (!merged.has(id)) merged.set(id, item)
    }
    materialOptions.value = [...merged.values()]
  } catch {
    // http.ts 已统一提示
  } finally {
    if (seq === searchSeq) materialLoading.value = false
  }
}

function handleMaterialChange(row: DemandFormRow) {
  if (row.materialId && unmatchedRowKeys.value.has(row.key)) {
    const nextUnmatched = new Set(unmatchedRowKeys.value)
    nextUnmatched.delete(row.key)
    unmatchedRowKeys.value = nextUnmatched
  }
  if (!row.materialId) {
    row.materialId = undefined
    row.materialName = ''
    row.spec = ''
    row.unit = ''
    return
  }
  const material = materialOptions.value.find((m) => m.id === row.materialId)
  if (material) {
    row.materialName = material.name
    row.spec = material.spec ?? ''
    row.unit = material.unit
  }
}

// ---------- 明细行编辑 ----------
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

function handleDecimalInput(
  row: DemandFormRow,
  field: 'quantity' | 'estPrice',
  value: string,
) {
  row[field] = sanitizeDecimal(value, field === 'quantity' ? 3 : 4)
}

function calcAmount(row: DemandFormRow): string {
  const qty = Number(row.quantity)
  const price = row.estPrice.trim() === '' ? 0 : Number(row.estPrice)
  if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price < 0) {
    return '0.00'
  }
  return (qty * price).toFixed(2)
}

/** 单价展示：最多 4 位小数，去掉末尾多余的零和小数点；空值/非数字原样返回 */
function formatPrice(v: string): string {
  if (v === null || v === undefined || v === '') return String(v ?? '')
  const text = String(v).trim()
  if (!text) return String(v)
  const num = Number(text)
  if (!Number.isFinite(num)) return String(v)
  const result = num.toFixed(4).replace(/\.?0+$/, '')
  return result === '-0' ? '0' : result
}

const totalAmount = computed(() =>
  form.items
    .reduce((sum, row) => sum + Number(calcAmount(row)), 0)
    .toFixed(2),
)

const dupRowFirstIndex = computed<Map<number, number>>(() => {
  const firstIndexByMaterialId = new Map<string, number>()
  const countByMaterialId = new Map<string, number>()
  form.items.forEach((row, index) => {
    if (!row.materialId) return
    if (!firstIndexByMaterialId.has(row.materialId)) {
      firstIndexByMaterialId.set(row.materialId, index)
    }
    countByMaterialId.set(
      row.materialId,
      (countByMaterialId.get(row.materialId) ?? 0) + 1,
    )
  })
  const duplicates = new Map<number, number>()
  form.items.forEach((row, index) => {
    if (!row.materialId) return
    const firstIndex = firstIndexByMaterialId.get(row.materialId)
    if (
      (countByMaterialId.get(row.materialId) ?? 0) >= 2 &&
      firstIndex !== undefined
    ) {
      duplicates.set(index, firstIndex)
    }
  })
  return duplicates
})

const duplicateMaterialHint = computed(() => {
  const entries = [...dupRowFirstIndex.value.entries()].filter(
    ([index, firstIndex]) => index !== firstIndex,
  )
  if (entries.length === 0) return ''
  const messages = entries.slice(0, 2).map(([index, firstIndex]) => {
    const row = form.items[index]
    return `第 ${index + 1} 行与第 ${firstIndex + 1} 行选了同一物料（${row.materialName}），请确认是否合并数量`
  })
  return entries.length > 2
    ? `${messages.join('；')}，共 ${entries.length} 处`
    : messages.join('；')
})

function rowClassName({ rowIndex }: { rowIndex: number }): string {
  const classes: string[] = []
  if (dupRowFirstIndex.value.has(rowIndex)) classes.push('is-dup-row')
  const row = form.items[rowIndex]
  if (row && unmatchedRowKeys.value.has(row.key)) classes.push('is-unmatched-row')
  return classes.join(' ')
}

function addRow() {
  if (isView.value) return
  form.items.push(createRow())
}

function removeRow(index: number) {
  if (isView.value || form.items.length <= 1) return
  form.items.splice(index, 1)
}

function validateItems(): string | null {
  if (form.items.length === 0) return '请至少添加一条明细'
  for (let i = 0; i < form.items.length; i++) {
    const row = form.items[i]
    const prefix = `第 ${i + 1} 行明细：`
    if (!row.materialName.trim()) return `${prefix}请填写物料名称`
    if (row.materialName.trim().length > 128) {
      return `${prefix}物料名称不能超过 128 个字符`
    }
    if (row.spec.trim().length > 128) {
      return `${prefix}规格型号不能超过 128 个字符`
    }
    if (!row.unit.trim()) return `${prefix}请填写单位`
    if (row.unit.trim().length > 16) return `${prefix}单位不能超过 16 个字符`
    if (!/^(?!0+(?:\.0+)?$)\d{1,15}(?:\.\d{1,3})?$/.test(row.quantity)) {
      return `${prefix}数量必须大于 0，且最多 3 位小数`
    }
    if (
      row.estPrice.trim() !== '' &&
      !/^\d{1,14}(?:\.\d{1,4})?$/.test(row.estPrice)
    ) {
      return `${prefix}单价必须大于等于 0，且最多 4 位小数`
    }
  }
  return null
}

// ---------- 打开 / 回填 ----------
function trimDecimal(value: string): string {
  if (!value.includes('.')) return value
  return value.replace(/0+$/, '').replace(/\.$/, '')
}

function resetForm() {
  form.title = ''
  form.needDate = ''
  form.remark = ''
  form.items = [createRow()]
  materialOptions.value = []
  materialLoading.value = false
  searchSeq += 1
  aiText.value = ''
  draftDateHint.value = ''
  degradedHint.value = ''
  unmatchedRowKeys.value = new Set()
}

let openSeq = 0

async function loadDetail(id: string, seq: number) {
  detailLoading.value = true
  try {
    const detail = await fetchDemand(id)
    if (seq !== openSeq) return
    const isCopy = props.mode === 'copy'
    const suffix = '（复制）'
    if (isCopy) {
      const base = detail.title.replace(/（复制）$/, '')
      form.title =
        base.length + suffix.length > 128
          ? base.slice(0, 128 - suffix.length) + suffix
          : base + suffix
    } else {
      form.title = detail.title
    }
    form.needDate = isCopy ? '' : (detail.needDate ?? '')
    form.remark = detail.remark ?? ''
    form.items =
      detail.items.length > 0
        ? detail.items.map((item) =>
            createRow({
              materialId: item.materialId ?? undefined,
              materialName: item.materialName,
              spec: item.spec ?? '',
              quantity: isCopy ? '' : trimDecimal(item.quantity),
              unit: item.unit,
              estPrice: trimDecimal(item.estPrice),
            }),
          )
        : [createRow()]
    for (const item of detail.items) {
      if (item.materialId) {
        ensureSelectedOption(item.materialId, item.materialName, item.spec)
      }
    }
  } catch {
    // http.ts 已统一提示，拉详情失败直接关闭抽屉
    if (seq === openSeq) emit('update:visible', false)
  } finally {
    if (seq === openSeq) detailLoading.value = false
  }
}

function openDrawer() {
  resetForm()
  nextTick(() => formRef.value?.clearValidate())
  if (
    (props.mode === 'edit' || props.mode === 'view' || props.mode === 'copy') &&
    props.demandId
  ) {
    const seq = ++openSeq
    loadDetail(props.demandId, seq)
  } else {
    openSeq += 1
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      openDrawer()
    } else {
      openSeq += 1
      searchSeq += 1
      detailLoading.value = false
      materialLoading.value = false
      nextTick(() => formRef.value?.clearValidate())
    }
  },
  { immediate: true },
)

// ---------- 保存 / 关闭 ----------
function handleVisibleChange(value: boolean) {
  emit('update:visible', value)
}

function handleClose() {
  if (saving.value) return
  emit('update:visible', false)
}

async function handleSubmit() {
  if (saving.value || detailLoading.value || isView.value) return
  if (!formRef.value) return

  try {
    await formRef.value.validate()
  } catch {
    return
  }

  const itemError = validateItems()
  if (itemError) {
    ElMessage.warning(itemError)
    return
  }

  const payload: DemandPayload = {
    title: form.title.trim(),
    items: form.items.map((row) => {
      const item: DemandItemPayload = {
        materialName: row.materialName.trim(),
        quantity: row.quantity.trim(),
        unit: row.unit.trim(),
      }
      if (row.materialId) item.materialId = row.materialId
      const spec = row.spec.trim()
      if (spec) item.spec = spec
      const estPrice = row.estPrice.trim()
      if (estPrice) item.estPrice = estPrice
      return item
    }),
  }
  const needDate = form.needDate.trim()
  if (needDate) payload.needDate = needDate
  const remark = form.remark.trim()
  if (remark) payload.remark = remark

  saving.value = true
  try {
    if (props.mode === 'create' || props.mode === 'copy') {
      await createDemand(payload)
    } else {
      if (!props.demandId) return
      await updateDemand(props.demandId, payload)
    }
    ElMessage.success('保存成功')
    emit('saved')
    emit('update:visible', false)
  } catch {
    // http.ts 已统一弹出错误提示，这里不再重复提示
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-drawer
    :model-value="visible"
    :title="drawerTitle"
    size="880px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div v-if="aiBlockVisible" class="ai-block">
      <div class="ai-title">AI 一句话填单</div>
      <el-input
        v-model="aiText"
        type="textarea"
        :rows="2"
        maxlength="500"
        show-word-limit
        :disabled="aiLoading || saving"
        placeholder="例如：下周三前要 200 个 5 层纸箱和 50 卷封箱胶带"
      />
      <div class="ai-actions">
        <el-button type="primary" plain :loading="aiLoading" :disabled="saving" @click="handleAiDraft">
          {{ aiLoading ? 'AI 正在理解…' : '帮我填' }}
        </el-button>
        <span class="ai-tip">只填空字段，不会覆盖你已经填的内容</span>
      </div>
      <el-alert v-if="degradedHint" :title="degradedHint" type="warning" :closable="false" show-icon />
    </div>

    <el-form
      ref="formRef"
      v-loading="detailLoading"
      :model="form"
      :rules="rules"
      label-width="96px"
      :disabled="isView"
      @submit.prevent
    >
      <el-form-item label="单据标题" prop="title">
        <el-input v-model="form.title" placeholder="请输入单据标题" maxlength="128" />
      </el-form-item>

      <el-form-item label="需求日期" prop="needDate">
        <el-date-picker
          v-model="form.needDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="选填"
          style="width: 100%"
        />
        <div v-if="draftDateHint" class="date-hint">原文提到「{{ draftDateHint }}」，请手动选择日期</div>
      </el-form-item>

      <el-form-item label="用途说明" prop="remark">
        <el-input
          v-model="form.remark"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="选填"
        />
      </el-form-item>
    </el-form>

    <div class="items-section">
      <div class="items-title">需求明细</div>
      <el-table
        v-loading="detailLoading"
        :data="form.items"
        row-key="key"
        :row-class-name="rowClassName"
        border
        size="small"
        style="width: 100%"
      >
        <el-table-column label="物料" width="160">
          <template #default="{ row }">
            <el-select
              v-model="row.materialId"
              filterable
              remote
              clearable
              :remote-method="searchMaterials"
              :loading="materialLoading"
              :disabled="isView"
              placeholder="搜索选择物料"
              style="width: 100%"
              @focus="searchMaterials('')"
              @change="handleMaterialChange(row)"
            >
              <el-option
                v-for="m in materialOptions"
                :key="m.id"
                :label="materialOptionLabel(m)"
                :value="m.id"
              />
            </el-select>
          </template>
        </el-table-column>

        <el-table-column label="名称" min-width="120">
          <template #default="{ row }">
            <el-input
              v-model="row.materialName"
              maxlength="128"
              :disabled="isView || Boolean(row.materialId)"
              placeholder="物料名称"
            />
          </template>
        </el-table-column>

        <el-table-column label="规格" min-width="120">
          <template #default="{ row }">
            <el-input
              v-model="row.spec"
              maxlength="128"
              :disabled="isView || Boolean(row.materialId)"
              placeholder="选填"
            />
          </template>
        </el-table-column>

        <el-table-column label="数量" width="75">
          <template #default="{ row }">
            <span v-if="isView">{{ formatQty(row.quantity) }}</span>
            <el-input
              v-else
              :model-value="row.quantity"
              inputmode="decimal"
              :disabled="isView"
              placeholder="0"
              @input="handleDecimalInput(row, 'quantity', String($event))"
            />
          </template>
        </el-table-column>

        <el-table-column label="单位" width="65">
          <template #default="{ row }">
            <el-input
              v-model="row.unit"
              maxlength="16"
              :disabled="isView || Boolean(row.materialId)"
              placeholder="单位"
            />
          </template>
        </el-table-column>

        <el-table-column label="单价" width="85">
          <template #default="{ row }">
            <span v-if="isView">{{ formatPrice(row.estPrice) }}</span>
            <el-input
              v-else
              :model-value="row.estPrice"
              inputmode="decimal"
              :disabled="isView"
              placeholder="0"
              @input="handleDecimalInput(row, 'estPrice', String($event))"
            />
          </template>
        </el-table-column>

        <el-table-column label="金额" width="85" align="right">
          <template #default="{ row }">{{ calcAmount(row) }}</template>
        </el-table-column>

        <el-table-column label="操作" width="55" align="center">
          <template #default="{ $index }">
            <el-button
              link
              type="danger"
              :disabled="isView || form.items.length <= 1"
              @click="removeRow($index)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="duplicateMaterialHint" class="duplicate-hint">
        {{ duplicateMaterialHint }}
      </div>

      <div class="items-footer">
        <el-button :disabled="isView" @click="addRow">+ 添加明细行</el-button>
        <span class="items-total">合计金额：{{ totalAmount }}</span>
      </div>
    </div>

    <template #footer>
      <template v-if="isView">
        <el-button @click="handleClose">关闭</el-button>
      </template>
      <template v-else>
        <el-button :disabled="saving" @click="handleClose">取消</el-button>
        <el-button
          type="primary"
          :loading="saving"
          :disabled="detailLoading"
          @click="handleSubmit"
        >
          保存
        </el-button>
      </template>
    </template>
  </el-drawer>
</template>

<style scoped>
.items-section {
  margin-top: 4px;
}

.items-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.items-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 12px;
}

.items-total {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

:deep(tr.is-dup-row > td) {
  background-color: #fef0f0 !important;
}

.duplicate-hint {
  margin-top: 8px;
  padding: 6px 10px;
  border-radius: 4px;
  background: #fef0f0;
  color: #f56c6c;
  font-size: 12px;
  line-height: 1.5;
}

:deep(tr.is-unmatched-row > td) {
  background-color: #fdf6ec !important;
}

.ai-block {
  margin-bottom: 16px;
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fafcff;
}

.ai-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.ai-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}

.ai-block :deep(.el-alert) {
  margin-top: 10px;
}

.ai-tip {
  font-size: 12px;
  color: #909399;
}

.date-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #e6a23c;
}
</style>
