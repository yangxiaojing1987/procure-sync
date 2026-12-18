import { createRouter, createWebHistory } from 'vue-router'
import DefaultLayout from '../layouts/DefaultLayout.vue'
import AuditLogList from '../views/AuditLogList.vue'
import DemandList from '../views/DemandList.vue'
import Login from '../views/Login.vue'
import MaterialList from '../views/MaterialList.vue'
import RfqCompare from '../views/RfqCompare.vue'
import RfqList from '../views/RfqList.vue'
import SupplierList from '../views/SupplierList.vue'
import { getToken, getUser } from '../utils/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: Login,
      meta: { public: true, title: '登录' },
    },
    {
      path: '/',
      component: DefaultLayout,
      redirect: () => (getUser()?.supplierId ? '/my-rfqs' : '/materials'),
      children: [
        {
          path: 'demands',
          name: 'demands',
          component: DemandList,
          meta: { title: '需求单' },
        },
        {
          path: 'rfqs',
          name: 'rfqs',
          component: RfqList,
          meta: { title: '询价单' },
        },
        {
          path: 'my-rfqs',
          name: 'myRfqs',
          component: () => import('../views/MyRfqList.vue'),
          meta: { title: '我的询价单', supplierOnly: true },
        },
        {
          path: 'orders',
          name: 'orders',
          component: () => import('../views/OrderList.vue'),
          meta: { title: '采购订单' },
        },
        {
          path: 'rfqs/:id/compare',
          name: 'rfqCompare',
          component: RfqCompare,
          meta: { title: '比价' },
        },
        {
          path: 'materials',
          name: 'materials',
          component: MaterialList,
          meta: { title: '物料主数据' },
        },
        {
          path: 'suppliers',
          name: 'suppliers',
          component: SupplierList,
          meta: { title: '供应商管理' },
        },
        {
          path: 'audit-logs',
          name: 'auditLogs',
          component: AuditLogList,
          meta: { title: '审计日志' },
        },
      ],
    },
  ],
})

router.beforeEach((to) => {
  const token = getToken()
  const isPublic = to.meta.public === true
  if (!isPublic && !token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.path === '/login' && token) {
    return '/'
  }
  const isSupplier = Boolean(getUser()?.supplierId)
  if (isSupplier && to.path !== '/my-rfqs') {
    return '/my-rfqs'
  }
  if (!isSupplier && to.meta.supplierOnly === true) {
    return '/materials'
  }
  return true
})

export default router
