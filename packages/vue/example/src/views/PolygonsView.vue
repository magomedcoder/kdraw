<script setup lang="ts">
import { polygon, rectangle } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

const area = polygon(
  [
    [37.606, 55.746],
    [37.612, 55.746],
    [37.612, 55.742],
    [37.606, 55.742],
  ],
  {
    color: '#1d4ed8',
    fillOpacity: 0.2,
  },
).bindTooltip('полигон').addTo(kd)

polygon(
  [
    [
      [37.618, 55.756],
      [37.628, 55.756],
      [37.628, 55.748],
      [37.618, 55.748],
    ],
    [
      [37.621, 55.754],
      [37.625, 55.754],
      [37.625, 55.751],
      [37.621, 55.751],
    ],
  ],
  {
    color: '#7c3aed',
    fillOpacity: 0.18,
  },
).bindTooltip('полигон с отверстием').addTo(kd)

const box = rectangle(
  [
    [37.614, 55.748],
    [37.62, 55.752],
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.15,
  },
).bindTooltip('прямоугольник').addTo(kd)
</script>

<template>
  <DemoShell
    title="Полигоны"
    text="polygon, отверстие и rectangle"
  >
    <template #toolbar>
      <button
        type="button"
        @click="area.setStyle({ fillOpacity: 0.4, color: '#0f766e' })"
      >стиль полигона</button>
      <button
        type="button"
        @click="box.bringToFront()"
      >прямоугольник наверх</button>
      <button
        type="button"
        @click="kd.fitBounds(area.getBounds(), { padding: [40, 40] })"
      >fitBounds</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>
