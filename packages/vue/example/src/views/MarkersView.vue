<script setup lang="ts">
import { ref } from 'vue'
import { DEFAULT_PIN_ICON, MapPinSet, Marker, circleMarker, createMapPin, createMarkerItem } from '@kdraw/core'
import type { MarkerNamedShape } from '@kdraw/core'
import { layoutSpiderfyRing, overlapOffsetRadiusPx, spiderfyRingRadiusPx } from '@kdraw/core/map'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { asMap } from '../lib/host'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 17,
  maxZoom: 19,
})
addOsm(kd)

const hit = ref('кликните по маркеру')
const shapes: MarkerNamedShape[] = ['circle', 'square', 'triangle', 'rhombus', 'target', 'arrow']
const pinSize: [number, number] = [26, 44]
const pinAnchor: [number, number] = [13, 44]
const stackXY: [number, number] = [37.61055, 55.74945]
const viewCenter: [number, number] = [37.6100, 55.7499]

const layer = new Marker().addTo(kd)
shapes.forEach((shape, index) => {
  layer.addMarker(createMarkerItem({
    xy: [37.60915 + index * 0.00034, 55.75035],
    shape,
    arrowDirection: 'right',
    radius: 8,
    color: '#1d4ed8',
    fillColor: '#93c5fd',
    tooltip: shape,
  }))
})

createMapPin({
  xy: [37.60935, 55.74995],
  iconUrl: DEFAULT_PIN_ICON,
  iconSize: pinSize,
  iconAnchor: pinAnchor,
  tooltip: 'MapPin',
  label: 'pin',
}).addTo(asMap(kd))

const pins = new MapPinSet(DEFAULT_PIN_ICON, pinSize, pinAnchor)
pins.addPoint([37.60985, 55.74995], 'MapPinSet A')
pins.addPoint([37.61025, 55.74995], 'MapPinSet B')
pins.addTo(asMap(kd))

const bulk = new Marker().addTo(kd)
const batch = []
for (let i = 0; i < 24; i++) {
  batch.push(createMarkerItem({
    xy: [37.60905 + (i % 8) * 0.00018, 55.74922 + Math.floor(i / 8) * 0.0001],
    shape: 'circle',
    radius: 3,
    color: '#64748b',
    fillColor: '#94a3b8',
    interactive: true,
  }))
}
bulk.addMarkers(batch)

const stacked = [
  circleMarker(stackXY, {
    radius: 8,
    color: '#1d4ed8',
    fillColor: '#93c5fd',
  })
    .bindTooltip('A')
    .addTo(kd),
  circleMarker(stackXY, {
    radius: 8,
    color: '#b45309',
    fillColor: '#fdba74',
  })
    .bindTooltip('B')
    .addTo(kd),
  circleMarker(stackXY, {
    radius: 8,
    color: '#0f766e',
    fillColor: '#99f6e4',
  })
    .bindTooltip('C')
    .addTo(kd),
]

function showAll() {
  kd.setView(viewCenter, 17)
}

function spiderfy() {
  const zoom = Number(kd.getZoom())
  const center = kd.xyToContainerPoint(stackXY)
  const radius = spiderfyRingRadiusPx(overlapOffsetRadiusPx(zoom), stacked.length)
  const layout = layoutSpiderfyRing(center, radius, stacked.length)
  layout.forEach((item, index) => {
    const marker = stacked[index]
    if (!marker) return
    marker.setXY(kd.containerPointToXY([item.containerX, item.containerY]))
  })
}

function resetStacked() {
  stacked.forEach((marker) => marker.setXY(stackXY))
}

kd.whenReady(() => {
  showAll()
  const container = kd.getContainer()
  container.addEventListener('click', (event) => {
    const rect = container.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const found = [
      ...layer.searchAtPoint(x, y, 4),
      ...bulk.searchAtPoint(x, y, 2),
    ]
    hit.value = found.length
      ? `hit-test: ${found.length} маркер(ов)`
      : 'hit-test: пусто'
  }, true)
})
</script>

<template>
  <DemoShell
    title="Маркеры"
    text="Фигуры, MapPin, пачка маркеров, hit-test и spiderfy в одном месте"
  >
    <template #toolbar>
      <button
        type="button"
        @click="showAll"
      >показать все</button>
      <button
        type="button"
        @click="spiderfy"
      >spiderfy</button>
      <button
        type="button"
        @click="resetStacked"
      >собрать</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <strong>Hit-test</strong>
      <pre>{{ hit }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
