<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const pageTitle = computed(() => (route.meta.title as string | undefined) ?? '')
</script>

<template>
  <el-container class="layout">
    <el-aside width="200px" class="layout__aside">
      <div class="layout__brand">采购协同管理系统</div>
      <div class="layout__group">M2 主数据</div>
      <el-menu :default-active="route.path" router class="layout__menu">
        <el-menu-item index="/materials">物料主数据</el-menu-item>
        <el-menu-item index="/suppliers">供应商管理</el-menu-item>
      </el-menu>
    </el-aside>

    <el-container class="layout__body">
      <el-header class="layout__header">
        <span class="layout__title">{{ pageTitle }}</span>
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

.layout__main {
  padding: 0;
  background: #f5f7fa;
  overflow: auto;
}
</style>
