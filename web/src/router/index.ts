import { createRouter, createWebHistory } from 'vue-router'
import DefaultLayout from '../layouts/DefaultLayout.vue'
import MaterialList from '../views/MaterialList.vue'
import SupplierList from '../views/SupplierList.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: DefaultLayout,
      redirect: '/materials',
      children: [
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
      ],
    },
  ],
})

export default router
