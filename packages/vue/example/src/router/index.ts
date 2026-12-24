import { createRouter, createWebHistory } from 'vue-router'
import MapView from '../views/MapView.vue'
import DrawView from '../views/DrawView.vue'
import SchemeView from '../views/SchemeView.vue'
import GraphView from '../views/GraphView.vue'
import ViewView from '../views/ViewView.vue'
import EventsView from '../views/EventsView.vue'
import LinesView from '../views/LinesView.vue'
import PolygonsView from '../views/PolygonsView.vue'
import CirclesView from '../views/CirclesView.vue'
import MarkersView from '../views/MarkersView.vue'
import GroupsView from '../views/GroupsView.vue'
import TilesView from '../views/TilesView.vue'
import ToolsView from '../views/ToolsView.vue'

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
      path: '/labels',
      redirect: '/draw'
    },
    {
      path: '/scheme',
      name: 'scheme',
      component: SchemeView
    },
    {
      path: '/graph',
      name: 'graph',
      component: GraphView
    },
    {
      path: '/view',
      name: 'view',
      component: ViewView
    },
    {
      path: '/coords',
      redirect: '/view' },
    {
      path: '/viewport',
      redirect: '/view' },
    {
      path: '/events',
      name: 'events',
      component: EventsView
    },
    {
      path: '/lines',
      name: 'lines',
      component: LinesView
    },
    {
      path: '/paths',
      redirect: '/lines' },
    {
      path: '/polygons',
      name: 'polygons',
      component: PolygonsView
    },
    {
      path: '/circles',
      name: 'circles',
      component: CirclesView
    },
    {
      path: '/markers',
      name: 'markers',
      component: MarkersView
    },
    {
      path: '/overlap',
      redirect: '/markers'
    },
    {
      path: '/groups',
      name: 'groups',
      component: GroupsView
    },
    {
      path: '/layers',
      redirect: '/groups'
    },
    {
      path: '/tiles',
      name: 'tiles',
      component: TilesView
    },
    {
      path: '/overlays',
      redirect: '/' },
    {
      path: '/tools',
      name: 'tools',
      component: ToolsView
    },
    {
      path: '/edit',
      redirect: '/tools'
    },
  ],
})

export default router
