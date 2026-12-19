<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  approveDemand,
  fetchDemand,
  fetchDemands,
  rejectDemand,
  submitDemand,
  withdrawDemand,
  type DemandListItem,
  type DemandQuery,
} from '../api/demand'
import DemandFormDrawer from '../components/DemandFormDrawer.vue'
import { getUser } from '../utils/auth'
import { can } from '../utils/permission'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'PENDING', label: '待审批', tagType: 'warning' as const },
  { value: 'APPROVED', label: '已通过', tagType: 'success' as const },
  { value: 'IN_RFQ', label: '询价中', tagType: 'primary' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'REJECTED', label: '已驳回', tagType: 'danger' as const },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

/** 本人判断按申请人主键比对，不用姓名（重名会误判） */
function isMine(row: DemandListItem): boolean {
  return getUser()?.id === row.requesterId
}

const loading = ref(false)
const rows = ref<DemandListItem[]>([])
const total = ref(0)

const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  status: '',
  dateRange: null as [string, string] | null,
  mine: false,
})

async function load() {
  loading.value = true
  try {
    // 只把真正有值的条件传给后端
    const params: DemandQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    if (query.status) params.status = query.status
    if (query.dateRange && query.dateRange.length === 2) {
      params.dateFrom = query.dateRange[0]
      params.dateTo = query.dateRange[1]
    }
    if (query.mine) params.mine = true

    const res = await fetchDemands(params)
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
  query.status = ''
  query.dateRange = null
  query.mine = false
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
const drawerMode = ref<'create' | 'edit' | 'view' | 'copy'>('create')
const drawerDemandId = ref<string | undefined>(undefined)

function openCreate() {
  drawerMode.value = 'create'
  drawerDemandId.value = undefined
  drawerVisible.value = true
}

function openView(row: DemandListItem) {
  drawerMode.value = 'view'
  drawerDemandId.value = row.id
  drawerVisible.value = true
}

function openEdit(row: DemandListItem) {
  drawerMode.value = 'edit'
  drawerDemandId.value = row.id
  drawerVisible.value = true
}

function openCopy(row: DemandListItem) {
  drawerMode.value = 'copy'
  drawerDemandId.value = row.id
  drawerVisible.value = true
}

const actionLoading = ref<string | null>(null)

async function handleSubmit(row: DemandListItem) {
  if (actionLoading.value) return
  actionLoading.value = row.id
  try {
    const detail = await fetchDemand(row.id)
    const missingMaterialCount = detail.items.filter(
      (item) => item.materialId === null,
    ).length
    const hasMissingMaterial = missingMaterialCount > 0
    try {
      await ElMessageBox.confirm(
        hasMissingMaterial
          ? `有 ${missingMaterialCount} 行明细未挂物料，这些行在询价时无法与供应商报价横向比价，仍要提交？`
          : '确认提交该需求单？',
        hasMissingMaterial ? '提交前确认' : '提交审批',
        {
          type: hasMissingMaterial ? 'warning' : 'info',
          confirmButtonText: hasMissingMaterial ? '仍然提交' : '确定',
          cancelButtonText: '取消',
        },
      )
    } catch {
      return
    }
    await submitDemand(row.id)
    ElMessage.success('提交成功')
    load()
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    actionLoading.value = null
  }
}

async function handleWithdraw(row: DemandListItem) {
  if (actionLoading.value) return
  actionLoading.value = row.id
  try {
    await withdrawDemand(row.id)
    ElMessage.success('已撤回')
    load()
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    actionLoading.value = null
  }
}

async function handleApprove(row: DemandListItem) {
  if (actionLoading.value) return
  let remark = ''
  try {
    const result = await ElMessageBox.confirm('确认通过该需求单？', '审批通过', {
      type: 'success',
      confirmButtonText: '通过',
      cancelButtonText: '取消',
      showInput: true,
      inputPlaceholder: '审批备注（可选）',
    })
    const data = result as unknown as { value?: string }
    remark = (data?.value ?? '').trim()
  } catch {
    return
  }
  actionLoading.value = row.id
  try {
    await approveDemand(row.id, remark ? { remark } : {})
    ElMessage.success('已通过')
    load()
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    actionLoading.value = null
  }
}

async function handleReject(row: DemandListItem) {
  if (actionLoading.value) return
  let reason = ''
  try {
    const result = await ElMessageBox.prompt('请输入驳回理由', '审批驳回', {
      confirmButtonText: '驳回',
      cancelButtonText: '取消',
      inputPlaceholder: '驳回理由（必填，≤200 字）',
      inputValidator: (value: string) =>
        value && value.trim() ? true : '请填写驳回理由',
    })
    reason = (result.value ?? '').trim()
  } catch {
    return
  }
  if (!reason) {
    ElMessage.warning('请填写驳回理由')
    return
  }
  actionLoading.value = row.id
  try {
    await rejectDemand(row.id, { reason })
    ElMessage.success('已驳回')
    load()
  } catch {
    // http.ts 已统一弹出错误提示
  } finally {
    actionLoading.value = null
  }
}

function formatMoney(value: string) {
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M3 需求管理 · 需求单</h2>
      <span class="page__hint">Vue3 + Element Plus + TypeScript · 对接 /api/demands</span>
      <el-button
        v-if="can('pd:demand:create')"
        class="page__create"
        type="primary"
        @click="openCreate"
      >
        新建需求单
      </el-button>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="单号 / 标题"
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
            style="width: 130px"
          >
            <el-option
              v-for="o in STATUS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="需求日期">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>

        <el-form-item label="只看我创建的">
          <el-switch v-model="query.mine" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border stripe style="width: 100%">
        <el-table-column label="单号" width="96" fixed="left">
          <template #default="{ row }">
            <div class="demand-no-cell">
              <el-button link type="primary" @click="openView(row)">
                {{ row.demandNo }}
              </el-button>
              <div class="demand-no-cell__dept" :title="row.deptName">
                {{ row.deptName }}
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="标题" min-width="128">
          <template #default="{ row }">
            <div class="title-cell" :title="row.title">{{ row.title }}</div>
          </template>
        </el-table-column>

        <el-table-column label="需求日期" width="100">
          <template #default="{ row }">{{ row.needDate || '—' }}</template>
        </el-table-column>

        <el-table-column label="金额" width="100" align="right">
          <template #default="{ row }">{{ formatMoney(row.totalAmount) }}</template>
        </el-table-column>

        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status)?.tagType ?? 'info'" size="small">
              {{ statusMeta(row.status)?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="190" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openView(row)">
              查看
            </el-button>
            <el-button
              v-if="row.status === 'DRAFT' && isMine(row)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="row.status === 'DRAFT' && isMine(row) && can('pd:demand:submit')"
              link
              type="primary"
              size="small"
              :disabled="actionLoading === row.id"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="can('pd:demand:create')"
              link
              type="primary"
              size="small"
              @click="openCopy(row)"
            >
              复制
            </el-button>
            <el-popconfirm
              v-if="row.status === 'PENDING' && isMine(row) && can('pd:demand:withdraw')"
              title="确认撤回该需求单？"
              @confirm="handleWithdraw(row)"
            >
              <template #reference>
                <el-button
                  link
                  type="primary"
                  size="small"
                  :disabled="actionLoading === row.id"
                >
                  撤回
                </el-button>
              </template>
            </el-popconfirm>
            <el-button
              v-if="row.status === 'PENDING' && !isMine(row) && can('ap:task:handle')"
              link
              type="primary"
              size="small"
              :disabled="actionLoading === row.id"
              @click="handleApprove(row)"
            >
              通过
            </el-button>
            <el-button
              v-if="row.status === 'PENDING' && !isMine(row) && can('ap:task:handle')"
              link
              type="danger"
              size="small"
              :disabled="actionLoading === row.id"
              @click="handleReject(row)"
            >
              驳回
            </el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无需求单" />
        </template>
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

    <DemandFormDrawer
      v-model:visible="drawerVisible"
      :mode="drawerMode"
      :demand-id="drawerDemandId"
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

.title-cell {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  white-space: normal;
  word-break: break-word;
}

.demand-no-cell {
  min-width: 0;
}

.demand-no-cell__dept {
  overflow: hidden;
  font-size: 12px;
  line-height: 16px;
  color: #909399;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
