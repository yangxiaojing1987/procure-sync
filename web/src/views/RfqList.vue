<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  fetchRfqs,
  fetchRfq,
  publishRfq,
  voidRfq,
  type RfqListItem,
  type RfqQuery,
} from '../api/rfq'
import RfqDetailDrawer from '../components/RfqDetailDrawer.vue'
import RfqFormDrawer from '../components/RfqFormDrawer.vue'
import { getUser } from '../utils/auth'
import { can } from '../utils/permission'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: '草稿', tagType: 'info' as const },
  { value: 'QUOTING', label: '询价中', tagType: 'warning' as const },
  { value: 'CLOSED', label: '已关闭', tagType: 'info' as const },
  { value: 'AWARDED', label: '已中标', tagType: 'success' as const },
  { value: 'VOID', label: '已作废', tagType: 'danger' as const },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((o) => o.value === status)
}

const loading = ref(true)
const rows = ref<RfqListItem[]>([])
const total = ref(0)

const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  status: '',
})

/**
 * 列表接口没有返回 createdBy，草稿行按需拉详情缓存创建人，
 * 用于「编辑」按钮仅对创建人展示。
 */
const ownerMap = ref<Record<string, string>>({})

function isOwner(row: RfqListItem): boolean {
  return ownerMap.value[row.id] === getUser()?.id
}

async function loadOwners(list: RfqListItem[]) {
  const drafts = list.filter(
    (row) => row.status === 'DRAFT' && !ownerMap.value[row.id],
  )
  if (drafts.length === 0) return
  await Promise.all(
    drafts.map(async (row) => {
      try {
        const detail = await fetchRfq(row.id)
        ownerMap.value = { ...ownerMap.value, [row.id]: detail.createdBy }
      } catch {
        // http.ts 已统一提示
      }
    }),
  )
}

async function load() {
  loading.value = true
  try {
    const params: RfqQuery = {
      page: query.page,
      pageSize: query.pageSize,
    }
    const keyword = query.keyword.trim()
    if (keyword) params.keyword = keyword
    if (query.status) params.status = query.status

    const res = await fetchRfqs(params)
    rows.value = res.items
    total.value = res.total
    await loadOwners(res.items)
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

const formVisible = ref(false)
const formMode = ref<'create' | 'edit' | 'view'>('create')
const formRfqId = ref<string | undefined>(undefined)

const detailVisible = ref(false)
const detailRfqId = ref<string | undefined>(undefined)

function openCreate() {
  formMode.value = 'create'
  formRfqId.value = undefined
  formVisible.value = true
}

function openEdit(row: RfqListItem) {
  formMode.value = 'edit'
  formRfqId.value = row.id
  formVisible.value = true
}

function openView(row: RfqListItem) {
  detailRfqId.value = row.id
  detailVisible.value = true
}

function handleDetailEdit(rfqId: string) {
  detailVisible.value = false
  formMode.value = 'edit'
  formRfqId.value = rfqId
  formVisible.value = true
}

function handleSaved() {
  load()
}

function handleDetailChanged() {
  load()
}

const actionLoading = ref<string | null>(null)

async function handlePublish(row: RfqListItem) {
  if (actionLoading.value) return
  actionLoading.value = row.id
  try {
    await publishRfq(row.id)
    ElMessage.success('已发布')
    load()
  } catch {
    // http.ts 已统一提示
  } finally {
    actionLoading.value = null
  }
}

async function handleVoid(row: RfqListItem) {
  if (actionLoading.value) return
  actionLoading.value = row.id
  try {
    await voidRfq(row.id)
    ElMessage.success('已作废')
    load()
  } catch {
    // http.ts 已统一提示
  } finally {
    actionLoading.value = null
  }
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page__header">
      <h2>M4 询价比价 · 询价单</h2>
      <span class="page__hint">Vue3 + Element Plus + TypeScript · 对接 /api/rfqs</span>
      <el-button
        v-if="can('rfq:create')"
        class="page__create"
        type="primary"
        @click="openCreate"
      >
        新建询价
      </el-button>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="询价单号"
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

        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table
        v-loading="loading"
        element-loading-text="加载中..."
        :data="rows"
        border
        stripe
        style="width: 100%"
      >
        <el-table-column label="询价单号" width="84">
          <template #default="{ row }">
            <el-button link type="primary" @click="openView(row)">
              {{ row.rfqNo }}
            </el-button>
          </template>
        </el-table-column>

        <el-table-column label="需求标题" min-width="134">
          <template #default="{ row }">
            <div class="demand-cell">
              <div class="demand-cell__title" :title="row.demandTitle">
                {{ row.demandTitle }}
              </div>
              <div class="demand-cell__no" :title="row.demandNo">
                {{ row.demandNo }}
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="受邀数" width="76" align="center">
          <template #default="{ row }">{{ row.supplierCount }} 家</template>
        </el-table-column>

        <el-table-column label="报价截止" width="138">
          <template #default="{ row }">{{ formatDateTime(row.deadline) }}</template>
        </el-table-column>

        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status)?.tagType ?? 'info'" size="small">
              {{ statusMeta(row.status)?.label ?? row.status }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="136" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.status === 'DRAFT' && isOwner(row)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-popconfirm
              v-if="row.status === 'DRAFT' && isOwner(row) && can('rfq:create')"
              title="确认发布该询价单？"
              @confirm="handlePublish(row)"
            >
              <template #reference>
                <el-button
                  link
                  type="primary"
                  size="small"
                  :disabled="actionLoading === row.id"
                >
                  发布
                </el-button>
              </template>
            </el-popconfirm>
            <el-popconfirm
              v-if="(row.status === 'DRAFT' || row.status === 'QUOTING') && isOwner(row) && can('rfq:void')"
              title="确认作废该询价单？"
              @confirm="handleVoid(row)"
            >
              <template #reference>
                <el-button
                  link
                  type="danger"
                  size="small"
                  :disabled="actionLoading === row.id"
                >
                  作废
                </el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无询价单" />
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

    <RfqFormDrawer
      v-model:visible="formVisible"
      :mode="formMode"
      :rfq-id="formRfqId"
      @saved="handleSaved"
    />

    <RfqDetailDrawer
      v-model:visible="detailVisible"
      :rfq-id="detailRfqId"
      @edit="handleDetailEdit"
      @changed="handleDetailChanged"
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

.demand-cell {
  min-width: 0;
}

.demand-cell__title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-height: 20px;
  white-space: normal;
  word-break: break-word;
}

.demand-cell__no {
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
