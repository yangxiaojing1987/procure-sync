<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { login } from '../api/auth'
import { setToken, setUser } from '../utils/auth'

const route = useRoute()
const router = useRouter()

const form = reactive({
  username: '',
  password: '',
})
const loading = ref(false)

function resolveRedirect(): string {
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/')) return redirect
  return '/'
}

async function handleLogin() {
  if (loading.value) return
  loading.value = true
  try {
    const res = await login({
      username: form.username.trim(),
      password: form.password,
    })
    setToken(res.token)
    setUser(res.user)
    ElMessage.success('登录成功')
    router.replace(resolveRedirect())
  } catch {
    // http.ts 已统一弹出错误提示，这里不再重复提示
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login">
    <el-card class="login__card" shadow="never">
      <div class="login__title">采购协同管理系统</div>
      <div class="login__subtitle">供应商与物料主数据平台</div>

      <el-form :model="form" @submit.prevent="handleLogin">
        <el-form-item>
          <el-input
            v-model="form.username"
            placeholder="用户名"
            clearable
            @keyup.enter="handleLogin"
          />
        </el-form-item>
        <el-form-item>
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="密码"
            @keyup.enter="handleLogin"
          />
        </el-form-item>
        <el-form-item>
          <el-button
            class="login__submit"
            type="primary"
            :loading="loading"
            @click="handleLogin"
          >
            登录
          </el-button>
        </el-form-item>
      </el-form>

      <div class="login__hint">演示账号 admin / 123456</div>
    </el-card>
  </div>
</template>

<style scoped>
.login {
  min-height: 100vh;
  padding: 24px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f7fa;
}

.login__card {
  width: 380px;
  max-width: 100%;
}

.login__title {
  font-size: 20px;
  font-weight: 600;
  color: #303133;
  text-align: center;
}

.login__subtitle {
  margin: 8px 0 24px;
  font-size: 13px;
  color: #909399;
  text-align: center;
}

.login__submit {
  width: 100%;
}

.login__hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
  text-align: center;
}
</style>
