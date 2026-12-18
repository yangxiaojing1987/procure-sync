<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  deleteMaterial,
  fetchMaterials,
  type MaterialItem,
  type MaterialQuery,
} from '../api/material'
import MaterialFormDrawer from '../components/MaterialFormDrawer.vue'
import { can } from '../utils/permission'

const CATEGORY_OPTIONS = [
  { value: 'IT', label: 'IT 设备' },
  { value: 'PACK', label: '包装耗材' },
  { value: 'WARE', label: '仓储器具' },
  { value: 'MEDIA', label: '摄影器材' },
]

function categoryLabel(code: string) {
  return CATEGORY_OPTIONS.find((o) => o.value === code)?.label ?? code
}

const loading = ref(false)
const rows = ref<MaterialItem[]>([])
const total = ref(0)

const drawerVisible = ref(false)
const drawerMode = ref<'create' | 'edit'>('create')
const editingId = ref<string | undefined>(undefined)

function openCreate() {
  drawerMode.value = 'create'
  editingId.value = undefined
  drawerVisible.value = true
}

function openEdit(row: MaterialItem) {
  drawerMode.value = 'edit'
  editingId.value = row.id
  drawerVisible.value = true
}

const query = reactive({
  page: 1,
  pageSize: 10,
  keyword: '',
  category: '',
  status: undefined as number | undefined,
})

async function load() {
  loading.value = true
  try {
    // 只把真正有值的条件传给后端，避免 keyword='' 被当成搜索空串
    const params: MaterialQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    if (query.category) params.category = query.category
    // 用 typeof 判断：清空下拉框时 Element Plus 可能给 '' 或 undefined，
    // 只认真正的数字，避免把空串传给后端触发校验错误
    if (typeof query.status === 'number') params.status = query.status

    const res = await fetchMaterials(params)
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
  query.category = ''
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

async function handleDelete(row: MaterialItem) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.name}」(${row.code})？这是软删除，可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  await deleteMaterial(row.id)
  ElMessage.success('已删除')
  // 删掉本页最后一条时回退一页，否则会停在空页
  if (rows.value.length === 1 && query.page > 1) query.page -= 1
  load()
}

function formatTime(value: string) {
  const d = new Date(value)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M2 主数据 · 物料</h2>
      <span class="page__hint">Vue3 + Element Plus + TypeScript · 对接 /api/materials</span>
      <el-button
        v-if="can('md:material:create')"
        class="page__create"
        type="primary"
        @click="openCreate"
      >
        新建物料
      </el-button>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="物料编码或名称"
            clearable
            style="width: 200px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>

        <el-form-item label="品类">
          <el-select
            v-model="query.category"
            placeholder="全部"
            clearable
            style="width: 140px"
          >
            <el-option
              v-for="o in CATEGORY_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="状态">
          <el-select
            v-model="query.status"
            placeholder="全部"
            clearable
            style="width: 120px"
          >
            <el-option label="启用" :value="1" />
            <el-option label="停用" :value="0" />
          </el-select>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border stripe style="width: 100%">
        <el-table-column prop="code" label="物料编码" width="120" />
        <el-table-column prop="name" label="物料名称" min-width="140" />
        <el-table-column label="规格型号" min-width="180">
          <template #default="{ row }">{{ row.spec || '—' }}</template>
        </el-table-column>
        <el-table-column label="品类" width="110">
          <template #default="{ row }">{{ categoryLabel(row.categoryCode) }}</template>
        </el-table-column>
        <el-table-column prop="unit" label="单位" width="70" align="center" />
        <el-table-column prop="taxRate" label="税率" width="80" align="right" />
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">
              {{ row.status === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="150">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="can('md:material:create')"
          label="操作"
          width="130"
          align="center"
        >
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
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

    <MaterialFormDrawer
      v-model:visible="drawerVisible"
      :mode="drawerMode"
      :material-id="editingId"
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
</style>
