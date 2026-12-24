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
    text: 'OSM, path, Marker, popup и tooltip',
    group: 'Сцены'
  },
  {
    path: '/draw',
    title: 'Схема',
    text: 'SimpleCRS, LabelText и collision',
    group: 'Сцены'
  },
  {
    path: '/scheme',
    title: 'План',
    text: 'Подложка, комнаты, маркеры и подписи',
    group: 'Сцены'
  },
  {
    path: '/graph',
    title: 'Граф',
    text: 'Две ноды, порт и ребро',
    group: 'Сцены'
  },
  {
    path: '/view',
    title: 'Вид',
    text: 'XY, zoom, pan, flyTo и события камеры',
    group: 'Ядро'
  },
  {
    path: '/events',
    title: 'События',
    text: 'click, hover, drag и popup на слоях',
    group: 'Ядро'
  },
  {
    path: '/lines',
    title: 'Линии',
    text: 'polyline, стиль, drag и addXY',
    group: 'Слои'
  },
  {
    path: '/polygons',
    title: 'Полигоны',
    text: 'polygon, отверстие и rectangle',
    group: 'Слои'
  },
  {
    path: '/circles',
    title: 'Круги',
    text: 'circle в метрах и circleMarker в пикселях',
    group: 'Слои'
  },
  {
    path: '/markers',
    title: 'Маркеры',
    text: 'Фигуры, MapPin, hit-test и spiderfy рядом',
    group: 'Слои'
  },
  {
    path: '/groups',
    title: 'Группы',
    text: 'layerGroup, featureGroup, Document, GeoJSON и overlay',
    group: 'Слои'
  },
  {
    path: '/tiles',
    title: 'Тайлы',
    text: 'OSM, opacity, EPSG3857CRS и EPSG3395CRS',
    group: 'Слои'
  },
  {
    path: '/tools',
    title: 'Инструменты',
    text: 'Правка, линейка, контур и контекстное меню',
    group: 'Инструменты'
  },
]

export const demoGroups = [...new Set(demos.map((item) => item.group))]
