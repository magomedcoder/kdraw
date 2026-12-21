import { createRouter, createWebHistory } from 'vue-router'
import MapView from '../views/map.vue'
import DrawView from '../views/draw.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'map',
      component: MapView,
    },
    {
      path: '/draw',
      name: 'draw',
      component: DrawView,
    },
  ],
})

export default router