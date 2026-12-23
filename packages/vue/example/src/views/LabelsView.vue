<script setup lang="ts">
import { CRS, LabelText, polygon, polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'

const kd = useKDraw({
  crs: CRS.Simple,
  center: [40, 20],
  zoom: 0,
  renderer: new LabelText({
    collisionFlg: true,
  }),
})

polyline(
  [
    [0, 0],
    [80, 40]
  ],
  {
    color: '#1d4ed8',
    weight: 3,
    text: 'Магистраль',
    textColor: '#0f172a',
    textSize: 13,
  }
).addTo(kd)

polyline(
  [
    [0, 20],
    [80, 20]
  ],
  {
    color: '#b45309',
    weight: 3,
    text: 'Параллель',
  }
).addTo(kd)

polygon(
  [
    [10, -30],
    [50, -30],
    [40, -5]
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.2,
    text: 'Участок',
  }
).addTo(kd)
</script>

<template>
  <DemoShell
    title="LabelText"
    text="Подписи векторных слоёв и collisionFlg на CRS.Simple"
  >
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>