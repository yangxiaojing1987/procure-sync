<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRouter } from 'vue-router'
import {
  fetchCompare,
  fetchQuotes,
  fetchRfq,
  publishRfq,
  voidRfq,
  type CompareResult,
  type QuoteDetail,
  type RfqDetail,
} from '../api/rfq'
import { formatQty } from '../utils/number'
import { getUser } from '../utils/auth'
import { can } from '../utils/permission'
import QuoteFormDrawer from './QuoteFormDrawer.vue'

const props = defineProps<{
  visible: boolean
  rfqId?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'edit', rfqId: string): void
  (e: 'changed'): void
}>()

const router = useRouter()

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'QUOTING', label: '询价中', tagType: 'warning' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'AWARDED', label: '已中标', tagType: 'success' as const },
  { value: 'VOID', label: '已作废', tagType: 'danger' as const },
]

const QUOTE_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: '已提交',
  AWARDED: '已中标',
  LOST: '未中标',
  WITHDRAWN: '已撤回',
}

function quoteStatusTagType(status: string) {
  if (status === 'AWARDED') return 'success'
  if (status === 'LOST' || status === 'WITHDRAWN') return 'info'
  return 'warning'
}

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const detail = ref<RfqDetail | null>(null)
const quotes = ref<QuoteDetail[]>([])
const compare = ref<CompareResult | null>(null)
const loading = ref(false)
const actionLoading = ref(false)

const quoteVisible = ref(false)
const quoteSupplierId = ref('')
const quoteSupplierCode = ref('')
const quoteSupplierName = ref('')
const quoteExisting = ref<QuoteDetail | null>(null)

let loadSeq = 0

async function loadAll() {
  const id = props.rfqId
  if (!id) return
  const seq = ++loadSeq
  loading.value = true
  try {
    const [rfqData, quoteData, compareData] = await Promise.all([
      fetchRfq(id),
      can('rfq:quote:view')
        ? fetchQuotes(id, true)
        : Promise.resolve(null),
      can('rfq:compare') ? fetchCompare(id) : Promise.resolve(null),
    ])
    if (seq !== loadSeq) return
    detail.value = rfqData
    quotes.value = quoteData?.items ?? []
    compare.value = compareData ?? null
  } catch {
    // http.ts 已统一提示
    if (seq === loadSeq) emit('update:visible', false)
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(
  () => [props.visible, props.rfqId] as const,
  ([visible]) => {
    if (visible) {
      quoteVisible.value = false
      loadAll()
    } else {
      loadSeq += 1
      loading.value = false
      quoteVisible.value = false
    }
  },
  { immediate: true },
)

const isOwner = computed(
  () => detail.value?.createdBy === getUser()?.id,
)

function formatDateTime(value: string) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function formatMoney(value: string) {
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function handleVisibleChange(value: boolean) {
  emit('update:visible', value)
}

function handleClose() {
  if (actionLoading.value) return
  emit('update:visible', false)
}

function openQuoteForSupplier(supplier: {
  supplierId: string
  supplierCode: string
  supplierName: string
}) {
  const existing =
    quotes.value.find((q) => q.supplierId === supplier.supplierId) ?? null
  quoteSupplierId.value = supplier.supplierId
  quoteSupplierCode.value = supplier.supplierCode
  quoteSupplierName.value = supplier.supplierName
  quoteExisting.value = existing
  quoteVisible.value = true
}

function handleQuoteSaved() {
  loadAll()
  emit('changed')
}

function handleEdit() {
  if (!detail.value) return
  emit('edit', detail.value.id)
}

async function handlePublish() {
  if (!detail.value || actionLoading.value) return
  try {
    await ElMessageBox.confirm('确认发布该询价单？', '发布确认', {
      type: 'warning',
      confirmButtonText: '发布',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  actionLoading.value = true
  try {
    await publishRfq(detail.value.id)
    ElMessage.success('已发布')
    await loadAll()
    emit('changed')
  } catch {
    // http.ts 已统一提示
  } finally {
    actionLoading.value = false
  }
}

async function handleVoid() {
  if (!detail.value || actionLoading.value) return
  try {
    await ElMessageBox.confirm('确认作废该询价单？', '作废确认', {
      type: 'warning',
      confirmButtonText: '作废',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  actionLoading.value = true
  try {
    await voidRfq(detail.value.id)
    ElMessage.success('已作废')
    await loadAll()
    emit('changed')
  } catch {
    // http.ts 已统一提示
  } finally {
    actionLoading.value = false
  }
}

function goCompare() {
  if (!detail.value) return
  const id = detail.value.id
  emit('update:visible', false)
  router.push({ name: 'rfqCompare', params: { id } })
}
</script>

<template>
  <el-drawer
    :model-value="visible"
    title="询价单详情"
    size="900px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div v-loading="loading" class="detail-body">
      <template v-if="detail">
        <!-- ① 单据头 -->
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="询价单号">
            {{ detail.rfqNo }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag
              :type="statusMeta(detail.status)?.tagType ?? 'info'"
              size="small"
            >
              {{ statusMeta(detail.status)?.label ?? detail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="需求单">
            {{ detail.demandNo }} {{ detail.demandTitle }}
          </el-descriptions-item>
          <el-descriptions-item label="报价截止">
            {{ formatDateTime(detail.deadline) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="受邀供应商数">
            {{ detail.supplierCount }} 家
          </el-descriptions-item>
        </el-descriptions>

        <!-- ② 受邀供应商 -->
        <div class="section-title">受邀供应商</div>
        <div class="supplier-list">
          <div
            v-for="s in detail.suppliers"
            :key="s.id"
            class="supplier-item"
          >
            <el-tag type="info">
              {{ s.supplierCode }} {{ s.supplierName }}
            </el-tag>
            <el-button
              v-if="detail.status === 'QUOTING' && can('rfq:quote:write')"
              link
              type="primary"
              size="small"
              @click="openQuoteForSupplier(s)"
            >
              录入报价
            </el-button>
          </div>
        </div>

        <!-- 报价情况 -->
        <template v-if="can('rfq:quote:view')">
          <div class="section-title">报价情况</div>
          <el-table :data="quotes" border size="small" style="width: 100%">
            <el-table-column prop="supplierName" label="供应商" min-width="160" />
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="quoteStatusTagType(row.status)"
                  size="small"
                >
                  {{ QUOTE_STATUS_LABELS[row.status] ?? row.status }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="含税总价" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.totalIncl) }}</template>
            </el-table-column>
            <el-table-column label="不含税总价" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.totalExcl) }}</template>
            </el-table-column>
            <el-table-column label="交期" width="80" align="center">
              <template #default="{ row }">
                {{ row.deliveryDays === null ? '—' : `${row.deliveryDays} 天` }}
              </template>
            </el-table-column>
            <el-table-column label="提交时间" width="140">
              <template #default="{ row }">{{ formatDateTime(row.submittedAt) }}</template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无报价" />
            </template>
          </el-table>
        </template>

        <!-- ③ 询价明细 -->
        <div class="section-title">询价明细</div>
        <el-table :data="detail.items" border size="small" style="width: 100%">
          <el-table-column prop="materialName" label="物料名称" min-width="140" />
          <el-table-column label="规格" min-width="140">
            <template #default="{ row }">{{ row.spec || '—' }}</template>
          </el-table-column>
          <el-table-column label="数量" width="100">
            <template #default="{ row }">{{ formatQty(row.quantity) }}</template>
          </el-table-column>
          <el-table-column prop="unit" label="单位" width="80" />
        </el-table>
      </template>
    </div>

    <template #footer>
      <template v-if="detail">
        <template v-if="detail.status === 'DRAFT' && isOwner">
          <el-button :disabled="actionLoading" @click="handleEdit">编辑</el-button>
          <el-button
            v-if="can('rfq:create')"
            :loading="actionLoading"
            type="primary"
            @click="handlePublish"
          >
            发布
          </el-button>
          <el-button
            v-if="can('rfq:void')"
            :disabled="actionLoading"
            type="danger"
            @click="handleVoid"
          >
            作废
          </el-button>
        </template>
        <template v-else-if="detail.status === 'QUOTING'">
          <el-button
            v-if="can('rfq:compare')"
            type="primary"
            @click="goCompare"
          >
            去比价
          </el-button>
          <el-button
            v-if="can('rfq:void') && isOwner"
            :disabled="actionLoading"
            type="danger"
            @click="handleVoid"
          >
            作废
          </el-button>
        </template>
        <template v-else-if="detail.status === 'AWARDED'">
          <el-button
            v-if="can('rfq:compare')"
            type="primary"
            @click="goCompare"
          >
            去比价
          </el-button>
        </template>
        <el-button @click="handleClose">关闭</el-button>
      </template>
      <el-button v-else @click="handleClose">关闭</el-button>
    </template>

    <QuoteFormDrawer
      v-model:visible="quoteVisible"
      :rfq-id="rfqId ?? ''"
      :supplier-id="quoteSupplierId"
      :supplier-code="quoteSupplierCode"
      :supplier-name="quoteSupplierName"
      :has-quote="quoteExisting !== null"
      :rfq-items="detail?.items ?? []"
      :quote="quoteExisting"
      @saved="handleQuoteSaved"
    />
  </el-drawer>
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

.supplier-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.supplier-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
</style>
