<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { clearAuth, getUser, type AuthUser } from '../utils/auth'
import { can } from '../utils/permission'

const route = useRoute()
const router = useRouter()
const pageTitle = computed(() => (route.meta.title as string | undefined) ?? '')
const user = ref<AuthUser | null>(getUser())
const isSupplier = computed(() => Boolean(getUser()?.supplierId))

function handleLogout() {
  clearAuth()
  router.replace('/login')
}
</script>

<template>
  <el-container class="layout">
    <el-aside width="200px" class="layout__aside">
      <div class="layout__brand">采购协同管理系统</div>
      <template v-if="!isSupplier">
        <div class="layout__group">采购业务</div>
        <el-menu :default-active="route.path" router class="layout__menu">
          <el-menu-item index="/demands">需求单</el-menu-item>
          <el-menu-item index="/rfqs">询价单</el-menu-item>
          <el-menu-item index="/orders">采购订单</el-menu-item>
        </el-menu>
        <template
          v-if="can('md:material:view') || can('md:supplier:view')"
        >
          <div class="layout__group">M2 主数据</div>
          <el-menu :default-active="route.path" router class="layout__menu">
            <el-menu-item
              v-if="can('md:material:view')"
              index="/materials"
            >
              物料主数据
            </el-menu-item>
            <el-menu-item
              v-if="can('md:supplier:view')"
              index="/suppliers"
            >
              供应商管理
            </el-menu-item>
          </el-menu>
        </template>
        <template v-if="can('sys:audit:view')">
          <div class="layout__group">系统管理</div>
          <el-menu :default-active="route.path" router class="layout__menu">
            <el-menu-item
              v-if="can('sys:audit:view')"
              index="/audit-logs"
            >
              审计日志
            </el-menu-item>
          </el-menu>
        </template>
      </template>
      <template v-if="isSupplier">
        <div class="layout__group">我的业务</div>
        <el-menu :default-active="route.path" router class="layout__menu">
          <el-menu-item index="/my-rfqs">我的询价单</el-menu-item>
        </el-menu>
      </template>
    </el-aside>

    <el-container class="layout__body">
      <el-header class="layout__header">
        <span class="layout__title">{{ pageTitle }}</span>
        <el-dropdown class="layout__user" trigger="click" @command="handleLogout">
          <span class="layout__user-trigger">
            <span class="layout__user-name">{{ user?.displayName || user?.username }}</span>
            <span
              v-if="user?.deptName || user?.supplierName"
              class="layout__user-dept"
            >
              {{ user.deptName || user.supplierName }}
            </span>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-header>
      <el-main class="layout__main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.layout {
  height: 100vh;
  background: #f5f7fa;
}

.layout__aside {
  background: #fff;
  border-right: 1px solid #e4e7ed;
  box-sizing: border-box;
}

.layout__brand {
  height: 60px;
  display: flex;
  align-items: center;
  padding: 0 20px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  border-bottom: 1px solid #e4e7ed;
}

.layout__group {
  padding: 16px 20px 8px;
  font-size: 12px;
  color: #909399;
}

.layout__menu {
  border-right: none;
}

.layout__body {
  min-width: 0;
}

.layout__header {
  height: 60px;
  display: flex;
  align-items: center;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
}

.layout__title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.layout__user {
  margin-left: auto;
  cursor: pointer;
}

.layout__user-trigger {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
}

.layout__user-name {
  font-size: 14px;
  color: #303133;
}

.layout__user-dept {
  font-size: 12px;
  color: #909399;
}

.layout__main {
  padding: 0;
  background: #f5f7fa;
  overflow: auto;
}
</style>
