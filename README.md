# KDraw

Библиотека интерактивных карт и схем - слои, объекты, геометрия и редактирование.

### Установка

Из git:

```bash
yarn add git+https://github.com/magomedcoder/kdraw.git
# или ветка / коммит
# yarn add git+https://github.com/magomedcoder/kdraw.git#main
# yarn add git+https://github.com/magomedcoder/kdraw.git#<commit>
```

В package.json:

```json
"kdraw": "git+https://github.com/magomedcoder/kdraw.git"
```

Локально:

```bash
yarn add file:../kdraw
```

Vue-адаптер (отдельный пакет):

```bash
yarn add file:../kdraw/packages/vue
```

---


```ts
import * as kdraw from 'kdraw'
import { tileLayer, xy } from 'kdraw/geo' // карта / тайлы
import { createPlaneViewport, destroyPlaneViewport } from 'kdraw/plane'
import { mountGraphScene, layoutToSceneXY } from 'kdraw/graph' // граф на plane
import { useKDraw, useKDrawPlane } from 'kdraw-vue' // Vue 3
import 'kdraw/css'
```

**x = lat** - широта (север-юг).  
**y = lng** - долгота (запад-восток).

В kdraw координаты сцены всегда в порядке `(x, y)` = `(lat, lng)`, а не как в GeoJSON (`[lng, lat]`).

Не путать `XY` (сцена) с `Point` (пиксели экрана/слоя).


## 1. Координаты

### XY / xy / toXY

```ts
const a = kdraw.xy(55.75, 37.61)
const b = new kdraw.XY(55.76, 37.62)
const c = kdraw.xy([55.75, 37.61])
const d = kdraw.xy({
  x: 55.75,
  y: 37.61
})
// внешний API с lat/lng -> числами в xy(x, y)
const e = kdraw.xy(row.lat, row.lng)

a.equals(b)
a.distanceTo(b) // метры на Earth CRS
a.wrap()
a.toBounds(500) // XYBounds вокруг точки
a.clone()
a.toString()
```

### XYBounds / xyBounds

```ts
const box = kdraw.xyBounds(
  [55.74, 37.60],
  [55.76, 37.62]
)
const box2 = kdraw.xyBounds([
  [55.74, 37.60],
  [55.76, 37.62],
])

box.extend([55.77, 37.63])
box.pad(0.1)
box.getCenter()
box.getSouthWest()
box.getNorthEast()
box.getNorthWest()
box.getSouthEast()
box.getWest()
box.getSouth()
box.getEast()
box.getNorth()
box.contains([55.75, 37.61])
box.intersects(box2)
box.overlaps(box2)
box.toBBoxString() // west,south,east,north
box.equals(box2)
box.isValid()
```

### Point / point (пиксели)

```ts
const p = kdraw.point(10, 20)
p.clone()
p.add([1, 2])
p.subtract([1, 1])
p.divideBy(2)
p.multiplyBy(2)
p.scaleBy([2, 3])
p.unscaleBy([2, 3])
p.round()
p.floor()
p.ceil()
p.trunc()
p.distanceTo([0, 0])
p.equals([10, 20])
p.contains(kdraw.point(1, 1))
p.toString()
```

---

## 2. Viewport

### Создание / уничтожение

```ts
// Карта
const kd = kdraw.viewport(document.getElementById('map')!, {
  center: [55.75, 37.61],
  zoom: 12,
  minZoom: 2,
  maxZoom: 18,
  editable: true,
  contextmenu: true,
})

// Схема
const kd = createPlaneViewport(el, {
  center: {
    x: 0,
    y: 0
  },
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new kdraw.LabelText({
    collisionFlg: false
  })
})
destroyPlaneViewport(plane)

kd.remove()
kd.whenReady(() => console.log('ready'))
kd.getContainer()
```

### Вид и зум

```ts
kd.setView([55.75, 37.61], 14)
kd.setZoom(13)
kd.zoomIn()
kd.zoomOut(1)
kd.setZoomAround([55.75, 37.61], 15)
kd.fitBounds(
  [
    [55.74, 37.60],
    [55.76, 37.62]
  ],
  { 
    padding: [20, 20]
  }
)
kd.fitWorld()
kd.panTo([55.76, 37.63])
kd.panBy([100, 50]) // пиксели
kd.flyTo([55.75, 37.61], 15)
kd.flyToBounds([[55.74, 37.60], [55.76, 37.62]])
kd.panInsideBounds([[55.7, 37.5], [55.8, 37.7]])
kd.panInside([55.75, 37.61], { padding: [40, 40] })
kd.setMaxBounds([[-90, -180], [90, 180]])
kd.setMinZoom(3)
kd.setMaxZoom(18)
kd.invalidateSize()
kd.stop()
```

### Геттеры

```ts
kd.getCenter() // XY
kd.getZoom()
kd.getBounds() // XYBounds
kd.getMinZoom()
kd.getMaxZoom()
kd.getBoundsZoom(bounds, false, paddingPoint)
kd.getSize() // Point
kd.getPixelBounds()
kd.getPixelOrigin()
kd.getPixelWorldBounds()
kd.getPane('overlayPane')
kd.getPanes()
kd.getZoomScale(15)
kd.getScaleZoom(2)
```

### Проекции и конвертации

```ts
kd.project(xy, zoom?) // Point
kd.unproject(point, zoom?) // XY
kd.xyToLayerPoint(xy)
kd.layerPointToXY(point)
kd.xyToContainerPoint(xy)
kd.containerPointToXY(point)
kd.containerPointToLayerPoint(point)
kd.layerPointToContainerPoint(point)
kd.mouseEventToContainerPoint(domEvent)
kd.mouseEventToLayerPoint(domEvent)
kd.mouseEventToXY(domEvent)
kd.wrapXY(xy)
kd.wrapXYBounds(bounds)
kd.distance(xy1, xy2)
```

### Слои на карте

```ts
kd.addLayer(layer)
kd.removeLayer(layer)
kd.hasLayer(layer)
kd.eachLayer((layer) => {})
kd.getRenderer(pathLayer)
kd.createPane('myPane')
```

### Popup / tooltip на карте

```ts
kd.openPopup('текст', [55.75, 37.61])
kd.closePopup()
kd.openTooltip('tip', [55.75, 37.61])
kd.closeTooltip()
```

### События viewport

```ts
kd.on('click', (e) => console.log(e.xy, e.containerPoint, e.originalEvent))
kd.on('dblclick mousedown mouseup mousemove', () => {})
kd.on('zoom zoomend move moveend', () => {})
kd.once('load', () => {})
kd.off('click', handler)
```

---

## 3. Общее для слоёв SceneObject

```ts
layer.addTo(kd)
layer.remove()
layer.removeFrom(kd)

layer.bindPopup('HTML или DOM', { maxWidth: 300 })
layer.unbindPopup()
layer.openPopup()
layer.openPopup([55.75, 37.61])
layer.closePopup()
layer.togglePopup()
layer.isPopupOpen()
layer.setPopupContent('новое')
layer.getPopup()

layer.bindTooltip('tip', { sticky: true })
layer.unbindTooltip()
layer.openTooltip()
layer.closeTooltip()
layer.toggleTooltip()
layer.isTooltipOpen()
layer.setTooltipContent('tip2')
layer.getTooltip()

layer.bindContextMenu({
  contextmenuItems: [{ 
    text: 'Удалить', callback: () => layer.remove()
  }],
})
layer.unbindContextMenu()
layer.addContextMenuItem({
  text: 'Ещё'
})
layer.removeContextMenuItemWithIndex(0)
layer.replaceContextMenuItem({
  text: 'Замена',
  index: 0
})

layer.on('click', () => {})
layer.off('click', handler)
```

Фабрики оверлеев отдельно:

```ts
const popup = kdraw.popup({
  maxWidth: 240
})
  .setContent('hi')
  .setXY([55.75, 37.61])
popup.openOn(kd)
popup.close()
popup.getXY()
popup.bringToFront()
popup.bringToBack()

const tip = kdraw.tooltip({ 
  direction: 'top'
})
  .setContent('tip')
  .setXY([55.75, 37.61])
tip.openOn(kd)
tip.setOpacity(0.9)
```

---

## 4. Path (polyline / polygon / circle / rectangle / circleMarker)

### Общее Path

```ts
path.setStyle({
  stroke: true,
  color: '#e11',
  weight: 3,
  opacity: 1,
  lineCap: 'round',
  lineJoin: 'round',
  dashArray: '6 4',
  fill: true,
  fillColor: '#06c',
  fillOpacity: 0.2,
})
path.redraw()
path.bringToFront()
path.bringToBack()
path.getElement() // у Canvas path обычно undefined
path.eachXY((xy) => console.log(xy.x, xy.y))
```

### polyline / Polyline

```ts
const line = kdraw.polyline(
  [
    [55.75, 37.61],
    [55.76, 37.63],
  ],
  { 
    color: '#e11',
    weight: 3
  }
).addTo(kd)

line.getXYs()
line.setXYs([
  [55.75, 37.61],
  [55.77, 37.64],
])
line.addXY([55.78, 37.65])
line.isEmpty()
line.getCenter()
line.getBounds()
line.closestLayerPoint(layerPoint)
line.toGeoJSON()

line.enableEdit()
line.editEnabled()
line.disableEdit()
line.toggleEdit()
```

### polygon / Polygon

```ts
const poly = kdraw.polygon(
  [
    [55.75, 37.61],
    [55.75, 37.63],
    [55.74, 37.63],
  ],
  {
    color: '#06c',
    fillOpacity: 0.2
  }
).addTo(kd)

poly.getXYs()
poly.setXYs([...])
poly.isEmpty()
poly.getCenter()
poly.getBounds()
poly.toGeoJSON()
poly.enableEdit()
poly.disableEdit()
```

### rectangle

```ts
const rect = kdraw.rectangle(
  [
    [55.74, 37.60],
    [55.76, 37.62],
  ],
  { fillOpacity: 0.1 }
).addTo(kd)

rect.getBounds()
rect.setBounds(kdraw.xyBounds([55.74, 37.60], [55.76, 37.62]))
```

### circle / Circle (радиус в метрах на geo)

```ts
const circle = kdraw.circle(
  [55.75, 37.61],
  {
    radius: 200,
    color: '#06c'
  }
).addTo(kd)
circle.getXY()
circle.setXY([55.751, 37.611])
circle.getRadius()
circle.setRadius(300)
circle.getBounds()
circle.setStyle({ fillOpacity: 0.3 })
```

### circleMarker (радиус в пикселях)

```ts
const cm = kdraw.circleMarker(
  [55.75, 37.61],
  {
    radius: 8,
    fillColor: '#e11'
  }
).addTo(kd)
cm.getXY()
cm.setXY([55.75, 37.62])
cm.getRadius()
cm.setRadius(12)
cm.toGeoJSON()
```

### PathDrag

```ts
const c = kdraw.circle(
  [55.75, 37.61],
  {
    radius: 50,
    draggable: true
  }
).addTo(kd)
c.dragging.enable()
c.dragging.disable()
c.dragging.enabled()
c.dragging.moved()
c.on('drag dragstart dragend', (e) => console.log(e.xy))
```

---

## 5. Marker / Icon

```ts
const icon = kdraw.icon({
  iconUrl: '/icons/pin.svg',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
  popupAnchor: [0, -24],
})
const div = kdraw.divIcon({ 
  className: 'pin',
  html: '<b>1</b>',
  iconSize: [20, 20]
})

const marker = kdraw.marker(
  [55.75, 37.61],
  { 
    icon,
    draggable: true
  }
).addTo(kd)
marker.getXY()
marker.setXY([55.76, 37.62])
marker.setIcon(div)
marker.getIcon()
marker.setZIndexOffset(1000)
marker.setOpacity(0.8)
marker.getElement()
marker.update()
marker.toGeoJSON()
marker.enableEdit()
marker.disableEdit()
marker.toggleEdit()
marker.editEnabled()
```

---

## 6. Группы, Document, GeoJSON, ImageOverlay

### layerGroup

```ts
const g = kdraw.layerGroup()
  .addTo(kd)

g.addLayer(marker)
g.removeLayer(marker)
g.hasLayer(marker)
g.clearLayers()
g.eachLayer((l) => {})
g.getLayers()
g.getLayer(id)
g.invoke('setStyle', { 
  color: '#333'
})
g.setZIndex(5)
g.toGeoJSON()
```

### featureGroup

```ts
const fg = kdraw.featureGroup([line, poly])
  .addTo(kd)
fg.addLayer(marker)
fg.removeLayer(marker)
fg.setStyle({ weight: 2 })
fg.bringToFront()
fg.bringToBack()
fg.getBounds()

kd.fitBounds(fg.getBounds())
```

### document / Document

```ts
const doc = kdraw.document()
  .addTo(kd)

// или createDocument([layer1, layer2])
doc.addObject(kdraw.marker([0, 0]))
doc.hasObject(obj)
doc.removeObject(obj)
doc.eachObject((o) => {})
doc.getObjects()
doc.clear()
```

### geoJSON

```ts
const gj = kdraw.geoJSON(featureCollection, {
  style: { 
    color: '#333'
  },
  pointToLayer: (f, xy) => kdraw.circleMarker(xy, {
    radius: 6
  }),
  onEachFeature: (f, lyr) => lyr.bindPopup(String(f.properties?.name ?? '')),
}).addTo(kd)

gj.addData(moreFeatures)
gj.resetStyle()
gj.resetStyle(oneLayer)
gj.setStyle({ weight: 2 })
gj.setStyle((feature) => ({ 
  color: feature.properties?.color
}))
```

Хелперы координат (именованные экспорты):

```ts
kdraw.coordsToXY([lng, lat]) // GeoJSON order -> XY
kdraw.xyToCoords(xy)
kdraw.coordsToXYs(coords, levelsDeep, coordsToXY)
kdraw.geometryToLayer(feature, options)
kdraw.asFeature(geojson)
kdraw.getFeature(layer)
```

### imageOverlay

```ts
const img = kdraw.imageOverlay(
  '/plan.png',
  [
    [0, 0],
    [100, 200]
  ],
  {
    opacity: 0.8,
    interactive: true
  }
).addTo(kd)

img.setUrl('/plan2.png')
img.setBounds([
  [0, 0],
  [120, 220]
])
img.getBounds()
img.setOpacity(0.5)
img.setZIndex(10)
img.setStyle({
  opacity: 0.4
})
img.bringToFront()
img.bringToBack()
img.getElement()
img.getCenter()
```

---

## 7. Тайлы

```ts
const tiles = kdraw.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
}).addTo(kd)

tiles.setUrl('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
tiles.redraw()
tiles.setOpacity(0.9)
tiles.bringToFront()
tiles.bringToBack()
```

CRS:

```ts
kdraw.viewport(el, {
  crs: kdraw.EPSG3857,
  center: [...],
  zoom: 10
})

kdraw.viewport(el, {
  crs: kdraw.EPSG3395,
  center: [...],
  zoom: 10
})

kdraw.viewport(el, {
  crs: kdraw.CRS.Simple,
  center: [0, 0],
  zoom: 0
})
```

---

## 8. LabelText / Canvas / CanvasMarker / Ruler

```ts
const labels = new kdraw.LabelText({
  collisionFlg: true
})
const kd = kdraw.viewport(el, {
  center: [0, 0],
  zoom: 0,
  crs: kdraw.CRS.Simple,
  renderer: labels,
})

kdraw.polyline(xys, {
  text: 'Волокно',
  textColor: '#111',
  textSize: 12,
  textAlign: 'center',
  textRotate: 0,
}).addTo(kd)

const canvas = kdraw.canvas() // отдельный renderer; на схемах лучше общий LabelText
kdraw.polyline(xys, {
  renderer: canvas
}).addTo(kd)

const pins = new kdraw.CanvasMarker({ }).addTo(kd)

const ruler = new kdraw.Ruler(kd, {
  getColor: () => '#392424'
})
ruler.show(true)
ruler.show(false)
```

---

## 9. Инструменты редактирования

Нужен editable: true

### useTool / registry

```ts
import { useTool, registerTool, releaseTool, releaseAllTools, getTool, listTools, drawPolylineTool, drawPolygonTool, drawPointTool, vertexEditTool } from 'kdraw'

const draw = useTool(kd, drawPolylineTool({
  color: '#e11'
}))
registerTool(kd, drawPolygonTool()) // синоним useTool
getTool(kd, 'draw-polyline')
listTools(kd)
releaseTool(kd, draw)
releaseAllTools(kd)

const line = kdraw.polyline(xys).addTo(kd)
useTool(line, vertexEditTool(kd))
```

### editTools

```ts
kd.editTools.startPolyline()
kd.editTools.startPolygon()
kd.editTools.startMarker()
kd.editTools.stopDrawing()
```

### Editable на слое

```ts
line.enableEdit()
line.disableEdit()
line.toggleEdit()
line.editEnabled()
```

---

## 10. Контекстное меню

```ts
const kd = kdraw.viewport(el, {
  center: [55.75, 37.61],
  zoom: 12,
  contextmenu: true,
  contextmenuItems: [
    {
      text: 'Маркер здесь',
      callback: (e) => kdraw.marker(e.xy).addTo(kd),
    },
    {
      separator: true
    },
    {
      text: 'Отмена', callback: () => {}
    },
  ],
})

// показать в точке контейнера / скрыть
kd.contextmenu?.showAt(containerPoint)
kd.contextmenu?.hide()
```

---

## 11. События слоя (сводка)

```ts
layer.on('click dblclick mousedown mouseup mouseover mouseout contextmenu', (e) => {
  console.log(e.xy)
})
path.on('dragstart drag dragend', (e) => console.log(e.xy))
```

---

### Graph на plane kdraw/graph

```ts
import * as kdraw from 'kdraw'
import { createPlaneViewport } from 'kdraw/plane'
import { mountGraphScene } from 'kdraw/graph'

const map = createPlaneViewport(el, {
  center: {
    x: 0,
    y: 0
  },
  zoom: -1,
  renderer: new kdraw.LabelText({
    collisionFlg: false
  }),
})
const layers = kdraw.document([]).addTo(map)

const mount = mountGraphScene(layers, {
  nodes: [{
    id: 'a',
    x: 0,
    y: 0,
    width: 160,
    height: 56,
    visual: {
      label: 'Node1',
      badge: 'Node2',
      inPorts: [
        { key: 'in' }
      ],
      outPorts: [
        { key: 'out' }
      ]
    }
  }],
  edges: [{
    id: 'e1',
    source: 'a',
    target: 'b',
    sourceOffset: {
      x: 160,
      y: 28
    },
    targetOffset: {
      x: 0,
      y: 28
    },
  }],
}, {
  onPortClick: (id, port) => {},
  onNodeDragEnd: (id, pos) => {},
})
```

---

## 12. Vue (kdraw-vue)

```ts
import { ref } from 'vue'
import * as kdraw from 'kdraw'
import { useKDraw, useKDrawPlane } from 'kdraw-vue'
import 'kdraw/css'

const el = ref<HTMLElement | null>(null)

// Карта
const { viewport } = useKDraw(el, {
  center: [55.75, 37.61],
  zoom: 12,
  editable: true,
  contextmenu: true,
  onReady(kd) {
    kdraw.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(kd)
  },
})

// Схема
useKDrawPlane(el, {
  center: {
    x: 0,
    y: 0
  },
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new kdraw.LabelText({
    collisionFlg: false
  }),
  onReady(kd) {
    kdraw.polyline([[10, 10], [100, 100]]).addTo(kd)
  },
})

viewport.value?.whenReady(() => {
  viewport.value?.setZoom(14)
})
```

```vue
<template>
  <div ref="el" />
</template>
```

`useKDraw(container, options?)` -> `{ viewport }`  
`useKDrawPlane(container, options?)` -> `{ viewport }`

- создаёт viewport, когда `container` появляется в DOM
- `remove()` / `destroyPlaneViewport` при unmount или `container = null`
- `options.onReady(kd)` - после готовности (как `kd.whenReady`)

---

CSS тема через переменные:

```css
.kdraw-container {
  --kdraw-bg: transparent;
  --kdraw-accent: #0ea5e9;
  --kdraw-surface: #111;
  --kdraw-surface-fg: #eee;
}
```
