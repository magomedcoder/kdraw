<script setup lang="ts">
import { CRS, LabelText, polygon, polyline, rectangle } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'

const kd = useKDraw({
  crs: CRS.Simple,
  center: [0, 0],
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new LabelText({
    collisionFlg: false,
  }),
})

polyline(
  [
    [10, 10],
    [100, 100],
  ],
  {
    color: '#1d4ed8',
    weight: 3,
    text: 'Линия'
  }
).addTo(kd)

rectangle(
  [
    [-80, -40],
    [-20, 20],
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.15,
    text: 'План'
  }
).addTo(kd)

polygon(
  [
    [40, -70],
    [90, -70],
    [70, -20],
  ],
  {
    color: '#b45309',
    fillOpacity: 0.2,
    text: 'Зона'
  }
).addTo(kd)
</script>

<template>
  <DemoShell
    title="Схема"
    text="CRS.Simple и LabelText: линия, прямоугольник и полигон с подписями"
  >
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>