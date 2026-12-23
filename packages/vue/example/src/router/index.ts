import { createRouter, createWebHistory } from 'vue-router'
import MapView from '../views/MapView.vue'
import DrawView from '../views/DrawView.vue'
import CoordsView from '../views/CoordsView.vue'
import ViewportView from '../views/ViewportView.vue'
import PathsView from '../views/PathsView.vue'
import MarkersView from '../views/MarkersView.vue'
import LayersView from '../views/LayersView.vue'
import TilesView from '../views/TilesView.vue'
import OverlaysView from '../views/OverlaysView.vue'
import LabelsView from '../views/LabelsView.vue'
import EditView from '../views/EditView.vue'
import ToolsView from '../views/ToolsView.vue'
import GraphView from '../views/GraphView.vue'
import OverlapView from '../views/OverlapView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'map',
      component: MapView
    },
    {
      path: '/map',
      redirect: '/'
    },
    {
      path: '/draw',
      name: 'draw',
      component: DrawView
    },
    {
      path: '/coords',
      name: 'coords',
      component: CoordsView
    },
    {
      path: '/viewport',
      name: 'viewport',
      component: ViewportView
    },
    {
      path: '/paths',
      name: 'paths',
      component: PathsView
    },
    {
      path: '/markers',
      name: 'markers',
      component: MarkersView
    },
    {
      path: '/layers',
      name: 'layers',
      component: LayersView
    },
    {
      path: '/tiles',
      name: 'tiles',
      component: TilesView
    },
    {
      path: '/overlays',
      name: 'overlays',
      component: OverlaysView
    },
    {
      path: '/labels',
      name: 'labels',
      component: LabelsView
    },
    {
      path: '/edit',
      name: 'edit',
      component: EditView
    },
    {
      path: '/tools',
      name: 'tools',
      component: ToolsView
    },
    {
      path: '/graph',
      name: 'graph',
      component: GraphView
    },
    {
      path: '/overlap',
      name: 'overlap',
      component: OverlapView
    }
  ]
})

export default router
