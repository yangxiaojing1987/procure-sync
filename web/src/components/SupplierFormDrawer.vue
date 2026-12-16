<script setup lang="ts">
import { nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  createSupplier,
  updateSupplier,
  type CreateSupplierPayload,
  type SupplierItem,
} from '../api/supplier'

const props = defineProps<{
  visible: boolean
  mode: 'create' | 'edit'
  supplierId?: string
  /** 编辑模式直接使用列表行数据回填（供应商没有详情接口） */
  supplier?: SupplierItem | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

const STATUS_OPTIONS = [
  { value: 1, label: '合格' },
  { value: 2, label: '观察' },
  { value: 0, label: '停用' },
]

interface SupplierForm {
  code: string
  name: string
  taxNo: string
  contactName: string
  contactPhone: string
  bankAccount: string
  qualificationExpire: string
  status: number
}

const DEFAULT_FORM: SupplierForm = {
  code: '',
  name: '',
  taxNo: '',
  contactName: '',
  contactPhone: '',
  bankAccount: '',
  qualificationExpire: '',
  status: 1,
}

const formRef = ref<FormInstance>()
const form = reactive<SupplierForm>({ ...DEFAULT_FORM })
const saving = ref(false)
const bankAccountMasked = ref<string | null>(null)

const rules: FormRules = {
  name: [
    { required: true, whitespace: true, message: '请输入供应商名称', trigger: 'blur' },
    { max: 128, message: '名称长度不能超过 128', trigger: 'blur' },
  ],
  taxNo: [
    { required: true, whitespace: true, message: '请输入统一社会信用代码', trigger: 'blur' },
    {
      pattern: /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/,
      message: '税号必须为 18 位统一社会信用代码',
      trigger: 'blur',
    },
  ],
  contactName: [{ max: 32, message: '联系人长度不能超过 32', trigger: 'blur' }],
  contactPhone: [{ max: 32, message: '联系电话长度不能超过 32', trigger: 'blur' }],
  bankAccount: [
    {
      validator: (
        _rule: any,
        value: any,
        callback: (error?: string | Error) => void,
      ) => {
        const cleaned = String(value ?? '').replace(/\s+/g, '')
        if (cleaned.length > 64) {
          callback(new Error('银行账号长度不能超过 64'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
  qualificationExpire: [
    { required: true, message: '请选择资质到期日', trigger: 'change' },
  ],
}

function resetForm() {
  Object.assign(form, DEFAULT_FORM)
}

function openDrawer() {
  resetForm()
  bankAccountMasked.value = null

  if (props.mode === 'edit' && props.supplier) {
    const s = props.supplier
    form.code = s.code
    form.name = s.name
    form.taxNo = s.taxNo ?? ''
    form.contactName = s.contactName ?? ''
    form.contactPhone = s.contactPhone ?? ''
    form.qualificationExpire = s.qualificationExpire ?? ''
    form.status = s.status
    bankAccountMasked.value = s.bankAccountMasked
    // 接口只返回脱敏值，故意不回填完整账号；输入框保持为空，留空即不修改
    form.bankAccount = ''
  }

  nextTick(() => formRef.value?.clearValidate())
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      openDrawer()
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
  if (saving.value) return
  if (!formRef.value) return

  try {
    await formRef.value.validate()
  } catch {
    return
  }

  const payload: CreateSupplierPayload = {
    name: form.name.trim(),
    taxNo: form.taxNo.trim(),
    qualificationExpire: form.qualificationExpire,
  }
  // 状态只能通过列表页「切换状态」走 PATCH /suppliers/:id/status 修改，
  // 编辑模式拼 payload 时不带 status
  if (props.mode === 'create') payload.status = form.status

  const contactName = form.contactName.trim()
  if (contactName || props.mode === 'edit') payload.contactName = contactName
  const contactPhone = form.contactPhone.trim()
  if (contactPhone || props.mode === 'edit') payload.contactPhone = contactPhone

  // 银行账号留空时字段完全不出现在 payload 里（连 undefined 都不带），
  // 这样编辑模式不会把库里原值清空
  const bankAccount = form.bankAccount.trim()
  if (bankAccount) payload.bankAccount = bankAccount

  saving.value = true
  try {
    if (props.mode === 'create') {
      await createSupplier(payload)
      ElMessage.success('新建成功')
    } else {
      if (!props.supplierId) return
      await updateSupplier(props.supplierId, payload)
      ElMessage.success('保存成功')
    }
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
    :title="mode === 'create' ? '新建供应商' : '编辑供应商'"
    size="520px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="96px"
      @submit.prevent
    >
      <el-form-item v-if="mode === 'edit'" label="供应商编码" prop="code">
        <el-input v-model="form.code" disabled />
      </el-form-item>

      <el-form-item label="供应商名称" prop="name">
        <el-input v-model="form.name" placeholder="请输入供应商名称" maxlength="128" />
      </el-form-item>

      <el-form-item label="信用代码" prop="taxNo">
        <el-input
          v-model="form.taxNo"
          placeholder="18 位统一社会信用代码"
          maxlength="18"
        />
      </el-form-item>

      <el-form-item label="联系人" prop="contactName">
        <el-input v-model="form.contactName" placeholder="选填" maxlength="32" />
      </el-form-item>

      <el-form-item label="联系电话" prop="contactPhone">
        <el-input v-model="form.contactPhone" placeholder="选填" maxlength="32" />
      </el-form-item>

      <el-form-item label="银行账号" prop="bankAccount">
        <div class="bank-field">
          <div v-if="mode === 'edit'" class="bank-current">
            当前账号：{{ bankAccountMasked || '—' }}
          </div>
          <el-input
            v-model="form.bankAccount"
            :placeholder="
              mode === 'create' ? '选填，如 6222 0000 0000 1009' : '留空表示不修改'
            "
          />
        </div>
      </el-form-item>

      <el-form-item label="资质到期日" prop="qualificationExpire">
        <el-date-picker
          v-model="form.qualificationExpire"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="请选择日期"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item v-if="mode === 'create'" label="状态" prop="status">
        <el-radio-group v-model="form.status">
          <el-radio v-for="o in STATUS_OPTIONS" :key="o.value" :value="o.value">
            {{ o.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button :disabled="saving" @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.bank-field {
  width: 100%;
}

.bank-current {
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
}
</style>
