<template>
  <div class="page">
    <el-empty description="供应商管理页面开发中" />
    <div class="page__hint">接口已就绪：GET / POST / PUT / PATCH /api/suppliers</div>
  </div>
</template>

<style scoped>
.page {
  padding: 24px;
  min-height: 100vh;
  box-sizing: border-box;
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.page__hint {
  font-size: 12px;
  color: #909399;
}
</style>
