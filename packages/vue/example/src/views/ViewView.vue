<script setup lang="ts">
import { ref } from 'vue'
import { toXY, toXYBounds } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 12,
  minZoom: 2,
  maxZoom: 18,
})
addOsm(kd)

const view = ref('ожидание событий')
const click = ref('кликните по карте')

kd.whenReady(() => {
  const center = toXY(MAP_CENTER)
  const box = toXYBounds([37.60, 55.74], [37.62, 55.76])
  view.value = [
    `center ${center.toString()}`,
    `bounds ${box.toBBoxString()}`,
    `contains center: ${box.contains(center)}`,
    `size ${kd.getSize().toString()}`,
    `zoom ${kd.getZoom()}`,
  ].join('\n')
})

kd.on('zoomend moveend click', (event) => {
  const type = String(event.type ?? 'event')
  view.value = `${type}: zoom ${Number(kd.getZoom()).toFixed(2)} center ${kd.getCenter().toString()}`
})

kd.on('click', (event) => {
  const xy = event.xy as { x: number, y: number }
  const point = kd.xyToContainerPoint(xy)
  click.value = [
    `xy ${xy.x.toFixed(5)}, ${xy.y.toFixed(5)}`,
    `container ${point.toString()}`,
    `distance to center ${toXY(xy).distanceTo(MAP_CENTER).toFixed(1)} м`,
  ].join('\n')
})
</script>

<template>
  <DemoShell
    title="Вид"
    text="XY, zoom, pan, flyTo, fitBounds и перевод в пиксели"
  >
    <template #toolbar>
      <button
        type="button"
        @click="kd.zoomIn()"
      >zoomIn</button>
      <button
        type="button"
        @click="kd.zoomOut()"
      >zoomOut</button>
      <button
        type="button"
        @click="kd.setZoom(14)"
      >setZoom 14</button>
      <button
        type="button"
        @click="kd.panBy([80, 40])"
      >panBy</button>
      <button
        type="button"
        @click="kd.flyTo(MAP_CENTER, 15)"
      >flyTo</button>
      <button
        type="button"
        @click="kd.fitBounds([[37.60, 55.74], [37.62, 55.76]], { padding: [20, 20] })"
      >fitBounds</button>
      <button
        type="button"
        @click="kd.setMaxBounds([[37.4, 55.6], [37.8, 55.9]])"
      >maxBounds</button>
      <button
        type="button"
        @click="kd.setView(MAP_CENTER, 12)"
      >сброс</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <strong>Вид</strong>
      <pre>{{ view }}</pre>
      <strong>Клик</strong>
      <pre>{{ click }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
