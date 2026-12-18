<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  changeSupplierStatus,
  fetchSuppliers,
  type SupplierItem,
  type SupplierQuery,
} from '../api/supplier'
import SupplierFormDrawer from '../components/SupplierFormDrawer.vue'
import { can } from '../utils/permission'

const STATUS_OPTIONS = [
  { value: 1, label: '合格', tagType: 'success' as const },
  { value: 2, label: '观察', tagType: 'warning' as const },
  { value: 0, label: '停用', tagType: 'info' as const },
]

function statusMeta(status: number) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const loading = ref(false)
const rows = ref<SupplierItem[]>([])
const total = ref(0)

const query = reactive({
  page: 1,
  pageSize: 10,
  keyword: '',
  status: undefined as number | undefined,
})

async function load() {
  loading.value = true
  try {
    // 只把真正有值的条件传给后端，避免 keyword='' 被当成搜索空串
    const params: SupplierQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    // 用 typeof 判断：清空下拉框时 Element Plus 可能给 '' 或 undefined，
    // 只认真正的数字，避免把空串传给后端触发校验错误
    if (typeof query.status === 'number') params.status = query.status

    const res = await fetchSuppliers(params)
    rows.value = res.items
    total.value = res.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  load()
}

function handleReset() {
  query.keyword = ''
  query.status = undefined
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

const drawerVisible = ref(false)
const drawerMode = ref<'create' | 'edit'>('create')
const editingId = ref<string | undefined>(undefined)
const editingSupplier = ref<SupplierItem | null>(null)

function handleCreate() {
  drawerMode.value = 'create'
  editingId.value = undefined
  editingSupplier.value = null
  drawerVisible.value = true
}

function handleEdit(row: SupplierItem) {
  drawerMode.value = 'edit'
  editingId.value = row.id
  editingSupplier.value = row
  drawerVisible.value = true
}

const statusDialogVisible = ref(false)
const statusTarget = ref<SupplierItem | null>(null)
const statusSubmitting = ref(false)
const statusForm = reactive({
  status: 1,
  reason: '',
})

function openStatusDialog(row: SupplierItem) {
  statusTarget.value = row
  statusForm.status = row.status
  statusForm.reason = ''
  statusDialogVisible.value = true
}

async function handleStatusSubmit() {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return

  const reason = statusForm.reason.trim()
  if (!reason) {
    ElMessage.warning('请填写变更理由')
    return
  }

  statusSubmitting.value = true
  try {
    await changeSupplierStatus(target.id, {
      status: statusForm.status,
      reason,
    })
    ElMessage.success('状态已更新')
    statusDialogVisible.value = false
    load()
  } catch {
    // http.ts 已统一弹出错误提示（含停用被拦的 DATA2016 未结订单提示），这里不再重复弹
  } finally {
    statusSubmitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M2 主数据 · 供应商</h2>
      <span class="page__hint">Vue3 + Element Plus + TypeScript · 对接 /api/suppliers</span>
      <el-button
        v-if="can('md:supplier:create')"
        class="page__create"
        type="primary"
        @click="handleCreate"
      >
        新建供应商
      </el-button>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="编码、名称或税号"
            clearable
            style="width: 200px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>

        <el-form-item label="状态">
          <el-select
            v-model="query.status"
            placeholder="全部"
            clearable
            style="width: 120px"
          >
            <el-option
              v-for="o in STATUS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border stripe style="width: 100%">
        <el-table-column prop="code" label="供应商编码" width="110" />
        <el-table-column prop="name" label="供应商名称" min-width="200" />
        <el-table-column prop="taxNo" label="税号" min-width="190" />
        <el-table-column label="联系人" width="90">
          <template #default="{ row }">{{ row.contactName || '—' }}</template>
        </el-table-column>
        <el-table-column label="电话" width="130">
          <template #default="{ row }">{{ row.contactPhone || '—' }}</template>
        </el-table-column>
        <el-table-column prop="bankAccountMasked" label="银行账号" width="120" />
        <el-table-column label="资质到期日" width="170">
          <template #default="{ row }">
            <template v-if="row.qualificationExpire">
              <span :class="{ 'expire-text': row.qualificationExpired }">
                {{ row.qualificationExpire }}
              </span>
              <el-tag
                v-if="row.qualificationExpired"
                class="expire-tag"
                type="danger"
                size="small"
              >
                已过期
              </el-tag>
            </template>
            <template v-else>—</template>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status)?.tagType ?? 'info'" size="small">
              {{ statusMeta(row.status)?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          v-if="can('md:supplier:create') || can('md:supplier:status')"
          label="操作"
          width="150"
          align="center"
        >
          <template #default="{ row }">
            <el-button
              v-if="can('md:supplier:create')"
              link
              type="primary"
              @click="handleEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="can('md:supplier:status')"
              link
              type="primary"
              @click="openStatusDialog(row)"
            >
              切换状态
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

    <el-dialog
      v-model="statusDialogVisible"
      title="切换供应商状态"
      width="460px"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px">
        <el-form-item label="供应商">
          <span>{{ statusTarget?.name }}</span>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-select v-model="statusForm.status" style="width: 100%">
            <el-option
              v-for="o in STATUS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更理由" required>
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="2"
            maxlength="200"
            show-word-limit
            placeholder="请输入变更理由"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="statusSubmitting" @click="statusDialogVisible = false">
          取消
        </el-button>
        <el-button
          type="primary"
          :loading="statusSubmitting"
          @click="handleStatusSubmit"
        >
          确定
        </el-button>
      </template>
    </el-dialog>

    <SupplierFormDrawer
      v-model:visible="drawerVisible"
      :mode="drawerMode"
      :supplier-id="editingId"
      :supplier="editingSupplier"
      @saved="load"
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

.page__create {
  margin-left: auto;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.expire-text {
  color: var(--el-color-danger);
}

.expire-tag {
  margin-left: 6px;
}
</style>
