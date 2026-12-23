<script setup lang="ts">
import { ref } from 'vue'
import { toXY, toXYBounds } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 13,
})
addOsm(kd)

const click = ref('кликните по карте')
const info = ref('')

kd.whenReady(() => {
  const center = toXY(MAP_CENTER)
  const box = toXYBounds([37.60, 55.74], [37.62, 55.76])
  info.value = [
    `center ${center.toString()}`,
    `bounds ${box.toBBoxString()}`,
    `contains center: ${box.contains(center)}`,
    `size ${kd.getSize().toString()}`,
    `zoom ${kd.getZoom()}`,
  ].join('\n')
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
    title="Координаты"
    text="XY / XYBounds, перевод в пиксели контейнера и расстояние"
  >
    <KDraw :kd="kd" />
    <template #side>
      <strong>Вид</strong>
      <pre>{{ info }}</pre>
      <strong>Клик</strong>
      <pre>{{ click }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>