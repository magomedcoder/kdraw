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

---


```ts
import * as kdraw from 'kdraw'
import { createPlaneViewport, destroyPlaneViewport } from 'kdraw/plane'
import { tileLayer, xy } from 'kdraw/geo' // карта / тайлы
import { mountGraphScene, layoutToSceneXY } from 'kdraw/graph' // граф на plane
import 'kdraw/css'
```

**x = lat** - широта (север–юг).  
**y = lng** - долгота (запад–восток).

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
const vp = kdraw.viewport(document.getElementById('map')!, {
  center: [55.75, 37.61],
  zoom: 12,
  minZoom: 2,
  maxZoom: 18,
  editable: true,
  contextmenu: true,
})

// Схема
const plane = createPlaneViewport(el, {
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

vp.remove()
vp.whenReady(() => console.log('ready'))
vp.getContainer()
```

### Вид и зум

```ts
vp.setView([55.75, 37.61], 14)
vp.setZoom(13)
vp.zoomIn()
vp.zoomOut(1)
vp.setZoomAround([55.75, 37.61], 15)
vp.fitBounds(
  [
    [55.74, 37.60],
    [55.76, 37.62]
  ],
  { 
    padding: [20, 20]
  }
)
vp.fitWorld()
vp.panTo([55.76, 37.63])
vp.panBy([100, 50]) // пиксели
vp.flyTo([55.75, 37.61], 15)
vp.flyToBounds([[55.74, 37.60], [55.76, 37.62]])
vp.panInsideBounds([[55.7, 37.5], [55.8, 37.7]])
vp.panInside([55.75, 37.61], { padding: [40, 40] })
vp.setMaxBounds([[-90, -180], [90, 180]])
vp.setMinZoom(3)
vp.setMaxZoom(18)
vp.invalidateSize()
vp.stop()
```

### Геттеры

```ts
vp.getCenter() // XY
vp.getZoom()
vp.getBounds() // XYBounds
vp.getMinZoom()
vp.getMaxZoom()
vp.getBoundsZoom(bounds, false, paddingPoint)
vp.getSize() // Point
vp.getPixelBounds()
vp.getPixelOrigin()
vp.getPixelWorldBounds()
vp.getPane('overlayPane')
vp.getPanes()
vp.getZoomScale(15)
vp.getScaleZoom(2)
```

### Проекции и конвертации

```ts
vp.project(xy, zoom?) // Point
vp.unproject(point, zoom?) // XY
vp.xyToLayerPoint(xy)
vp.layerPointToXY(point)
vp.xyToContainerPoint(xy)
vp.containerPointToXY(point)
vp.containerPointToLayerPoint(point)
vp.layerPointToContainerPoint(point)
vp.mouseEventToContainerPoint(domEvent)
vp.mouseEventToLayerPoint(domEvent)
vp.mouseEventToXY(domEvent)
vp.wrapXY(xy)
vp.wrapXYBounds(bounds)
vp.distance(xy1, xy2)
```

### Слои на карте

```ts
vp.addLayer(layer)
vp.removeLayer(layer)
vp.hasLayer(layer)
vp.eachLayer((layer) => {})
vp.getRenderer(pathLayer)
vp.createPane('myPane')
```

### Popup / tooltip на карте

```ts
vp.openPopup('текст', [55.75, 37.61])
vp.closePopup()
vp.openTooltip('tip', [55.75, 37.61])
vp.closeTooltip()
```

### События viewport

```ts
vp.on('click', (e) => console.log(e.xy, e.containerPoint, e.originalEvent))
vp.on('dblclick mousedown mouseup mousemove', () => {})
vp.on('zoom zoomend move moveend', () => {})
vp.once('load', () => {})
vp.off('click', handler)
```

---

## 3. Общее для слоёв SceneObject

```ts
layer.addTo(vp)
layer.remove()
layer.removeFrom(vp)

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
popup.openOn(vp)
popup.close()
popup.getXY()
popup.bringToFront()
popup.bringToBack()

const tip = kdraw.tooltip({ 
  direction: 'top'
})
  .setContent('tip')
  .setXY([55.75, 37.61])
tip.openOn(vp)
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

### `polyline` / `Polyline`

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
).addTo(vp)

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
).addTo(vp)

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
).addTo(vp)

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
).addTo(vp)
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
).addTo(vp)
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
).addTo(vp)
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
).addTo(vp)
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
const g = kdraw.layerGroup().addTo(vp)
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
  .addTo(vp)
fg.addLayer(marker)
fg.removeLayer(marker)
fg.setStyle({ weight: 2 })
fg.bringToFront()
fg.bringToBack()
fg.getBounds()
vp.fitBounds(fg.getBounds())
```

### document / Document

```ts
const doc = kdraw.document().addTo(vp)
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
}).addTo(vp)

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
).addTo(vp)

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
const tiles = kdraw.tileLayer('https://tile.example/{z}/{x}/{y}.png', {
  maxZoom: 19,
}).addTo(vp)

tiles.setUrl('https://other/{z}/{x}/{y}.png')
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
const vp = kdraw.viewport(el, {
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
}).addTo(vp)

const canvas = kdraw.canvas() // отдельный renderer; на схемах лучше общий LabelText
kdraw.polyline(xys, {
  renderer: canvas
}).addTo(vp)

const pins = new kdraw.CanvasMarker({ }).addTo(vp)

const ruler = new kdraw.Ruler(vp, {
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

const draw = useTool(vp, drawPolylineTool({
  color: '#e11'
}))
registerTool(vp, drawPolygonTool()) // синоним useTool
getTool(vp, 'draw-polyline')
listTools(vp)
releaseTool(vp, draw)
releaseAllTools(vp)

const line = kdraw.polyline(xys).addTo(vp)
useTool(line, vertexEditTool(vp))
```

### editTools

```ts
vp.editTools.startPolyline()
vp.editTools.startPolygon()
vp.editTools.startMarker()
vp.editTools.stopDrawing()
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
const vp = kdraw.viewport(el, {
  center: [55.75, 37.61],
  zoom: 12,
  contextmenu: true,
  contextmenuItems: [
    {
      text: 'Маркер здесь',
      callback: (e) => kdraw.marker(e.xy).addTo(vp),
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
vp.contextmenu?.showAt(containerPoint)
vp.contextmenu?.hide()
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

CSS тема через переменные:

```css
.kdraw-container {
  --kdraw-bg: transparent;
  --kdraw-accent: #0ea5e9;
  --kdraw-surface: #111;
  --kdraw-surface-fg: #eee;
}
```
