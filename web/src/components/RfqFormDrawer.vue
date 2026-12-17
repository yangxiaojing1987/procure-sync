<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { fetchDemands, type DemandListItem } from '../api/demand'
import {
  createRfq,
  fetchRfq,
  updateRfq,
  type RfqDetail,
} from '../api/rfq'
import {
  fetchSuppliers,
  type SupplierItem,
} from '../api/supplier'

const props = defineProps<{
  visible: boolean
  mode: 'create' | 'edit' | 'view'
  rfqId?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

interface RfqFormState {
  demandId: string
  deadline: string
  supplierIds: string[]
}

const formRef = ref<FormInstance>()
const form = reactive<RfqFormState>({
  demandId: '',
  deadline: '',
  supplierIds: [],
})

const demandOptions = ref<DemandListItem[]>([])
const supplierOptions = ref<SupplierItem[]>([])
const viewDetail = ref<RfqDetail | null>(null)

const demandLoading = ref(false)
const supplierLoading = ref(false)
const detailLoading = ref(false)
const saving = ref(false)

const isView = computed(() => props.mode === 'view')
const isCreate = computed(() => props.mode === 'create')
const drawerTitle = computed(() => {
  if (props.mode === 'create') return '新建询价单'
  if (props.mode === 'edit') return '编辑询价单'
  return '询价单详情'
})

const rules: FormRules = {
  demandId: [{ required: true, message: '请选择需求单', trigger: 'change' }],
  deadline: [{ required: true, message: '请选择报价截止时间', trigger: 'change' }],
  supplierIds: [
    {
      type: 'array',
      required: true,
      message: '请至少选择一家供应商',
      trigger: 'change',
    },
  ],
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** 接口 ISO 时间 → el-date-picker value-format 的本地时间+偏移格式 */
function toPickerValue(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const offsetMinutes = -d.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  const offset = `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${offset}`
}

function supplierFallback(rfqSupplier: {
  supplierId: string
  supplierCode: string
  supplierName: string
}): SupplierItem {
  return {
    id: rfqSupplier.supplierId,
    code: rfqSupplier.supplierCode,
    name: rfqSupplier.supplierName,
    taxNo: null,
    contactName: null,
    contactPhone: null,
    bankAccountMasked: null,
    qualificationExpire: null,
    qualificationExpired: false,
    status: 1,
    createdAt: '',
    updatedAt: '',
  }
}

async function loadApprovedDemands() {
  demandLoading.value = true
  try {
    const res = await fetchDemands({ status: 'APPROVED', page: 1, pageSize: 100 })
    demandOptions.value = res.items
  } catch {
    demandOptions.value = []
  } finally {
    demandLoading.value = false
  }
}

async function loadSuppliers(rfqDetail?: RfqDetail | null) {
  supplierLoading.value = true
  try {
    const res = await fetchSuppliers({ status: 1, page: 1, pageSize: 100 })
    const enabled = res.items.filter((item) => item.status === 1)
    const map = new Map(enabled.map((item) => [item.id, item]))
    // 编辑/查看时，若已选供应商不在启用列表里，补一个兜底 option 避免显示裸 id
    if (rfqDetail) {
      for (const supplier of rfqDetail.suppliers) {
        if (!map.has(supplier.supplierId)) {
          map.set(supplier.supplierId, supplierFallback(supplier))
        }
      }
    }
    supplierOptions.value = [...map.values()]
  } catch {
    supplierOptions.value = []
  } finally {
    supplierLoading.value = false
  }
}

function resetForm() {
  form.demandId = ''
  form.deadline = ''
  form.supplierIds = []
  demandOptions.value = []
  supplierOptions.value = []
  viewDetail.value = null
}

let openSeq = 0

async function openDrawer() {
  const seq = ++openSeq
  resetForm()
  nextTick(() => formRef.value?.clearValidate())

  if (isCreate.value) {
    loadApprovedDemands()
    loadSuppliers(null)
    return
  }

  if (!props.rfqId) return
  detailLoading.value = true
  try {
    const detail = await fetchRfq(props.rfqId)
    if (seq !== openSeq) return
    viewDetail.value = detail
    form.demandId = detail.demandId
    form.deadline = toPickerValue(detail.deadline)
    form.supplierIds = detail.suppliers.map((s) => s.supplierId)
    await loadSuppliers(detail)
  } catch {
    if (seq === openSeq) emit('update:visible', false)
  } finally {
    if (seq === openSeq) detailLoading.value = false
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      openDrawer()
    } else {
      openSeq += 1
      detailLoading.value = false
      nextTick(() => formRef.value?.clearValidate())
    }
  },
  { immediate: true },
)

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

  if (!isCreate.value && !props.rfqId) return

  const deadlineDate = new Date(form.deadline)
  if (
    Number.isNaN(deadlineDate.getTime()) ||
    deadlineDate.getTime() <= Date.now()
  ) {
    ElMessage.warning('报价截止时间必须晚于当前时间')
    return
  }
  if (!form.supplierIds || form.supplierIds.length === 0) {
    ElMessage.warning('请至少选择一家供应商')
    return
  }

  saving.value = true
  try {
    if (isCreate.value) {
      await createRfq({
        demandId: form.demandId,
        deadline: form.deadline,
        supplierIds: form.supplierIds,
      })
    } else {
      await updateRfq(props.rfqId as string, {
        deadline: form.deadline,
        supplierIds: form.supplierIds,
      })
    }
    ElMessage.success('保存成功')
    emit('saved')
    emit('update:visible', false)
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-drawer
    :model-value="visible"
    :title="drawerTitle"
    size="600px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <el-form
      ref="formRef"
      v-loading="detailLoading"
      :model="form"
      :rules="rules"
      label-width="104px"
      :disabled="isView"
      @submit.prevent
    >
      <el-form-item label="需求单" prop="demandId">
        <template v-if="isCreate">
          <el-select
            v-model="form.demandId"
            filterable
            :loading="demandLoading"
            placeholder="请选择已通过审批的需求单"
            no-data-text="暂无已通过审批的需求单"
            style="width: 100%"
          >
            <el-option
              v-for="d in demandOptions"
              :key="d.id"
              :label="`${d.demandNo} ${d.title}`"
              :value="d.id"
            />
          </el-select>
          <div
            v-if="!demandLoading && demandOptions.length === 0"
            class="field-hint"
          >
            暂无已通过审批的需求单，请先在需求管理中完成审批
          </div>
        </template>
        <span v-else>
          {{ viewDetail?.demandNo }} {{ viewDetail?.demandTitle }}
        </span>
      </el-form-item>

      <el-form-item label="报价截止时间" prop="deadline">
        <el-date-picker
          v-model="form.deadline"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
          placeholder="请选择报价截止时间"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item label="受邀供应商" prop="supplierIds">
        <el-select
          v-model="form.supplierIds"
          multiple
          filterable
          :loading="supplierLoading"
          placeholder="请选择受邀供应商"
          style="width: 100%"
        >
          <el-option
            v-for="s in supplierOptions"
            :key="s.id"
            :label="`${s.code} ${s.name}`"
            :value="s.id"
          />
        </el-select>
      </el-form-item>
    </el-form>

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
.field-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
}
</style>
