<script setup lang="ts">
import { ref } from 'vue'
import { circleMarker } from '@kdraw/core'
import { layoutSpiderfyRing, overlapOffsetRadiusPx, spiderfyRingRadiusPx } from '@kdraw/core/map'
import { metricsFor } from '@kdraw/core/zoom-ui'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 15,
})
addOsm(kd)

const markers = [
  circleMarker(MAP_CENTER, {
    radius: 8,
    color: '#1d4ed8',
    fillColor: '#93c5fd'
  })
    .bindTooltip('A')
    .addTo(kd),
  circleMarker(MAP_CENTER, {
    radius: 8,
    color: '#b45309',
    fillColor: '#fdba74'
  })
    .bindTooltip('B')
    .addTo(kd),
  circleMarker(MAP_CENTER, {
    radius: 8,
    color: '#0f766e',
    fillColor: '#99f6e4'
  })
    .bindTooltip('C')
    .addTo(kd),
]

const info = ref('')

function refreshInfo() {
  const zoom = Number(kd.getZoom())
  const metrics = metricsFor(zoom, 'worldIcon', { surface: 'map' })
  info.value = [
    `zoom ${zoom}`,
    `overlap radius ${overlapOffsetRadiusPx(zoom)} px`,
    `spiderfy ${spiderfyRingRadiusPx(overlapOffsetRadiusPx(zoom), markers.length)} px`,
    `worldIcon ${JSON.stringify(metrics)}`,
  ].join('\n')
}

function spiderfy() {
  const zoom = Number(kd.getZoom())
  const center = kd.xyToContainerPoint(MAP_CENTER)
  const radius = spiderfyRingRadiusPx(overlapOffsetRadiusPx(zoom), markers.length)
  const layout = layoutSpiderfyRing(center, radius, markers.length)
  layout.forEach((item, index) => {
    const marker = markers[index]
    if (!marker) return
    marker.setXY(kd.containerPointToXY([item.containerX, item.containerY]))
  })
  refreshInfo()
}

function reset() {
  markers.forEach((marker) => marker.setXY(MAP_CENTER))
  refreshInfo()
}

kd.whenReady(() => refreshInfo())
kd.on('zoomend', () => refreshInfo())
</script>

<template>
  <DemoShell
    title="Overlap и zoom UI"
    text="Раскладка совпадающих маркеров и метрики"
  >
    <template #toolbar>
      <button
        type="button"
        @click="spiderfy"
      >spiderfy</button>
      <button
        type="button"
        @click="reset"
      >собрать</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <pre>{{ info }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>