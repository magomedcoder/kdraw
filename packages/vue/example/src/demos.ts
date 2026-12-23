export type DemoLink = {
  path: string
  title: string
  text: string
  group: string
}

export const demos: DemoLink[] = [
  {
    path: '/',
    title: 'Карта',
    text: 'Тайлы OSM, path, Marker, popup и tooltip',
    group: 'Сцены'
  },
  {
    path: '/draw',
    title: 'Схема',
    text: 'CRS.Simple, LabelText и векторные слои',
    group: 'Сцены'
  },
  {
    path: '/coords',
    title: 'Координаты',
    text: 'XY, XYBounds, проекции и клик по карте',
    group: 'Ядро'
  },
  {
    path: '/viewport',
    title: 'Viewport',
    text: 'Вид, зум, pan, flyTo, fitBounds и события',
    group: 'Ядро'
  },
  {
    path: '/paths',
    title: 'Path',
    text: 'polyline, polygon, rectangle, circle, circleMarker, drag',
    group: 'Слои'
  },
  {
    path: '/markers',
    title: 'Marker',
    text: 'Фигуры, подписи, MapPin и hit-test',
    group: 'Слои'
  },
  {
    path: '/layers',
    title: 'Группы и данные',
    text: 'layerGroup, featureGroup, Document, GeoJSON, imageOverlay',
    group: 'Слои'
  },
  {
    path: '/tiles',
    title: 'Тайлы и CRS',
    text: 'tileLayer, opacity, EPSG3857 и EPSG3395',
    group: 'Слои'
  },
  {
    path: '/overlays',
    title: 'Popup и tooltip',
    text: 'Привязка к слоям и открытие на карте',
    group: 'UI'
  },
  {
    path: '/labels',
    title: 'LabelText',
    text: 'Подписи path и collision на схеме',
    group: 'UI'
  },
  {
    path: '/edit',
    title: 'Редактирование',
    text: 'editTools, enableEdit и рисование',
    group: 'Инструменты'
  },
  {
    path: '/tools',
    title: 'Линейка и контур',
    text: 'Ruler, PolygonDrawController, contextmenu',
    group: 'Инструменты'
  },
  {
    path: '/graph',
    title: 'Graph',
    text: 'mountGraphScene: ноды, порты и рёбра',
    group: 'Схемы'
  },
  {
    path: '/overlap',
    title: 'Overlap и zoom UI',
    text: 'Spiderfy-раскладка и метрики zoom-ui',
    group: 'Схемы'
  },
]
