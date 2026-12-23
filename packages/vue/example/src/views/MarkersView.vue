<script setup lang="ts">
import { ref } from 'vue'
import { DEFAULT_PIN_ANCHOR, DEFAULT_PIN_ICON, DEFAULT_PIN_SIZE, MapPinSet, Marker, createMapPin, createMarkerItem } from '@kdraw/core'
import type { MarkerNamedShape } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { asMap } from '../lib/host'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

const hit = ref('кликните по маркеру')
const shapes: MarkerNamedShape[] = ['circle', 'square', 'triangle', 'rhombus', 'target', 'arrow']

const layer = new Marker().addTo(kd)
shapes.forEach((shape, index) => {
  layer.addMarker(createMarkerItem({
    xy: [37.606 + index * 0.002, 55.752],
    shape,
    arrowDirection: 'right',
    radius: 8,
    color: '#1d4ed8',
    fillColor: '#93c5fd',
    label: shape,
    tooltip: shape,
  }))
})

createMapPin({
  xy: [37.61, 55.748],
  iconUrl: DEFAULT_PIN_ICON,
  iconSize: DEFAULT_PIN_SIZE,
  iconAnchor: DEFAULT_PIN_ANCHOR,
  tooltip: 'MapPin',
  label: 'pin',
}).addTo(asMap(kd))

const pins = new MapPinSet(DEFAULT_PIN_ICON, DEFAULT_PIN_SIZE, DEFAULT_PIN_ANCHOR)
pins.addPoint([37.614, 55.747], 'MapPinSet A')
pins.addPoint([37.616, 55.746], 'MapPinSet B')
pins.addTo(asMap(kd))

const bulk = new Marker().addTo(kd)
const batch = []
for (let i = 0; i < 400; i++) {
  batch.push(createMarkerItem({
    xy: [37.60 + (i % 20) * 0.0012, 55.744 + Math.floor(i / 20) * 0.0008],
    shape: 'circle',
    radius: 3,
    color: '#64748b',
    fillColor: '#94a3b8',
    interactive: true,
  }))
}
bulk.addMarkers(batch)

kd.whenReady(() => {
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
    title="Marker"
    text="Фигуры, MapPin, MapPinSet, пачка маркеров и searchAtPoint"
  >
    <KDraw :kd="kd" />
    <template #side>
      <strong>Hit-test</strong>
      <pre>{{ hit }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>