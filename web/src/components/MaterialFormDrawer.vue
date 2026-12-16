<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  checkDuplicate,
  createMaterial,
  fetchMaterial,
  updateMaterial,
  type CreateMaterialPayload,
  type DuplicateItem,
} from '../api/material'

const props = defineProps<{
  visible: boolean
  mode: 'create' | 'edit'
  materialId?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

const CATEGORY_OPTIONS = [
  { value: 'IT', label: 'IT 设备' },
  { value: 'PACK', label: '包装耗材' },
  { value: 'WARE', label: '仓储器具' },
  { value: 'MEDIA', label: '摄影器材' },
]

interface MaterialForm {
  code: string
  name: string
  spec: string
  categoryCode: string
  unit: string
  taxRate: string
  status: number
}

const DEFAULT_FORM: MaterialForm = {
  code: '',
  name: '',
  spec: '',
  categoryCode: '',
  unit: '台',
  taxRate: '13.00',
  status: 1,
}

const formRef = ref<FormInstance>()
const form = reactive<MaterialForm>({ ...DEFAULT_FORM })

const saving = ref(false)
const detailLoading = ref(false)

const rules: FormRules = {
  code: [
    { required: true, message: '请输入物料编码', trigger: 'blur' },
    { max: 32, message: '编码长度不能超过 32', trigger: 'blur' },
    {
      pattern: /^[A-Za-z0-9-]+$/,
      message: '编码只能包含字母、数字与短横线',
      trigger: 'blur',
    },
  ],
  name: [
    { required: true, whitespace: true, message: '请输入物料名称', trigger: 'blur' },
    { max: 128, message: '名称长度不能超过 128', trigger: 'blur' },
  ],
  spec: [{ max: 128, message: '规格长度不能超过 128', trigger: 'blur' }],
  categoryCode: [
    { required: true, message: '请选择品类', trigger: 'change' },
  ],
  unit: [
    { required: true, whitespace: true, message: '请输入计量单位', trigger: 'blur' },
    { max: 16, message: '单位长度不能超过 16', trigger: 'blur' },
  ],
  taxRate: [
    { required: true, message: '请输入税率', trigger: 'blur' },
    {
      pattern: /^\d{1,3}(\.\d{1,2})?$/,
      message: '税率格式不正确，应为最多两位小数的数字，如 13 或 13.00',
      trigger: 'blur',
    },
  ],
}

// ---------- 查重 ----------
const dup = reactive<{ strong: DuplicateItem[]; weak: DuplicateItem[] }>({
  strong: [],
  weak: [],
})
const dupLoading = ref(false)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
let checkSeq = 0
let openSeq = 0

function clearDuplicate() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = undefined
  }
  checkSeq += 1
  dup.strong = []
  dup.weak = []
  dupLoading.value = false
}

function scheduleDuplicateCheck() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = undefined

  if (!props.visible) return

  const name = form.name.trim()
  if (!name) {
    clearDuplicate()
    return
  }

  debounceTimer = setTimeout(() => {
    debounceTimer = undefined
    runDuplicateCheck()
  }, 400)
}

async function runDuplicateCheck() {
  const name = form.name.trim()
  if (!name) return

  const spec = form.spec.trim()
  const params: { name: string; spec?: string; excludeId?: string } = { name }
  if (spec) params.spec = spec
  if (props.mode === 'edit' && props.materialId) {
    params.excludeId = props.materialId
  }

  const seq = ++checkSeq
  dupLoading.value = true
  try {
    const res = await checkDuplicate(params)
    if (seq !== checkSeq) return
    dup.strong = res.strong
    dup.weak = res.weak
  } catch {
    // http.ts 已统一弹出错误提示
    if (seq === checkSeq) {
      dup.strong = []
      dup.weak = []
    }
  } finally {
    if (seq === checkSeq) dupLoading.value = false
  }
}

watch([() => form.name, () => form.spec], () => {
  scheduleDuplicateCheck()
})

function formatScore(score: number) {
  return `${Math.round(score * 100)}%`
}

// ---------- 打开 / 回填 ----------
function resetForm() {
  Object.assign(form, DEFAULT_FORM)
}

async function openDrawer() {
  const currentOpen = ++openSeq
  clearDuplicate()
  detailLoading.value = false
  resetForm()
  nextTick(() => formRef.value?.clearValidate())

  if (props.mode === 'edit' && props.materialId) {
    detailLoading.value = true
    try {
      const detail = await fetchMaterial(props.materialId)
      if (currentOpen !== openSeq) return
      form.code = detail.code
      form.name = detail.name
      form.spec = detail.spec ?? ''
      form.categoryCode = detail.categoryCode
      form.unit = detail.unit
      form.taxRate = detail.taxRate
      form.status = detail.status
      // 回填会触发 name/spec 的 watch，等防抖到点后会带着 excludeId 自动查重
    } catch {
      // http.ts 已统一提示，拉详情失败直接关闭抽屉
      if (currentOpen === openSeq) emit('update:visible', false)
    } finally {
      if (currentOpen === openSeq) detailLoading.value = false
    }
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
      clearDuplicate()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
  openSeq += 1
  checkSeq += 1
})

// ---------- 保存 / 关闭 ----------
function handleVisibleChange(value: boolean) {
  emit('update:visible', value)
}

function handleClose() {
  if (saving.value) return
  emit('update:visible', false)
}

async function handleSubmit() {
  if (saving.value || detailLoading.value) return
  if (!formRef.value) return

  try {
    await formRef.value.validate()
  } catch {
    return
  }

  const payload: CreateMaterialPayload = {
    code: form.code.trim(),
    name: form.name.trim(),
    categoryCode: form.categoryCode,
    unit: form.unit.trim(),
    taxRate: form.taxRate.trim(),
    status: form.status,
  }
  const spec = form.spec.trim()
  if (spec || props.mode === 'edit') payload.spec = spec

  saving.value = true
  try {
    if (props.mode === 'create') {
      await createMaterial(payload)
      ElMessage.success('新建成功')
    } else {
      if (!props.materialId) return
      await updateMaterial(props.materialId, payload)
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
    :title="mode === 'create' ? '新建物料' : '编辑物料'"
    size="520px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <el-form
      ref="formRef"
      v-loading="detailLoading"
      :model="form"
      :rules="rules"
      label-width="96px"
      :disabled="detailLoading"
      @submit.prevent
    >
      <el-form-item label="物料编码" prop="code">
        <el-input
          v-model="form.code"
          placeholder="如 MA-1021，只能字母、数字与短横线"
          maxlength="32"
          :disabled="mode === 'edit'"
        />
      </el-form-item>

      <el-form-item label="物料名称" prop="name">
        <el-input v-model="form.name" placeholder="请输入物料名称" maxlength="128" />
      </el-form-item>

      <el-form-item label="规格型号" prop="spec">
        <el-input v-model="form.spec" placeholder="选填" maxlength="128" />
      </el-form-item>

      <!-- 查重提示：只提示，不阻断保存 -->
      <div v-if="dupLoading" class="dup-checking">正在查重…</div>
      <el-alert
        v-if="dup.strong.length"
        class="dup-strong"
        type="warning"
        :closable="false"
        show-icon
        title="已存在高度相似的物料，请确认是否重复创建"
      >
        <div v-for="item in dup.strong" :key="item.id" class="dup-item">
          <span class="dup-code">{{ item.code }}</span>
          <span class="dup-name">{{ item.name }}</span>
          <span v-if="item.spec" class="dup-spec">{{ item.spec }}</span>
          <span class="dup-score">{{ formatScore(item.score) }}</span>
        </div>
      </el-alert>
      <div v-if="dup.weak.length" class="dup-weak">
        <div class="dup-weak__title">以下物料名称相近，供参考</div>
        <div v-for="item in dup.weak" :key="item.id" class="dup-item">
          <span class="dup-code">{{ item.code }}</span>
          <span class="dup-name">{{ item.name }}</span>
          <span v-if="item.spec" class="dup-spec">{{ item.spec }}</span>
          <span class="dup-score">{{ formatScore(item.score) }}</span>
        </div>
      </div>

      <el-form-item label="品类" prop="categoryCode">
        <el-select
          v-model="form.categoryCode"
          placeholder="请选择品类"
          style="width: 100%"
        >
          <el-option
            v-for="o in CATEGORY_OPTIONS"
            :key="o.value"
            :label="o.label"
            :value="o.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="计量单位" prop="unit">
        <el-input v-model="form.unit" placeholder="如 台 / 块 / 箱" maxlength="16" />
      </el-form-item>

      <el-form-item label="税率" prop="taxRate">
        <el-input v-model="form.taxRate" placeholder="如 13.00" />
      </el-form-item>

      <el-form-item label="状态" prop="status">
        <el-radio-group v-model="form.status">
          <el-radio :value="1">启用</el-radio>
          <el-radio :value="0">停用</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>

    <template #footer>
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
  </el-drawer>
</template>

<style scoped>
.dup-checking {
  margin: -8px 0 12px 96px;
  font-size: 12px;
  color: #909399;
}

.dup-strong {
  margin: 0 0 16px 0;
}

.dup-weak {
  margin: -8px 0 16px 0;
  padding: 8px 12px;
  background: #f4f4f5;
  border-radius: 4px;
  font-size: 12px;
  color: #909399;
}

.dup-weak__title {
  margin-bottom: 4px;
}

.dup-item {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  line-height: 22px;
}

.dup-code {
  font-family: monospace;
  font-weight: 600;
}

.dup-spec {
  opacity: 0.85;
}

.dup-score {
  margin-left: auto;
  font-weight: 600;
  white-space: nowrap;
}
</style>
