<script setup lang="ts">
import { polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

const line = polyline(
  [
    [37.604, 55.748],
    [37.61, 55.75],
    [37.616, 55.753],
  ],
  {
    color: '#e11',
    weight: 4,
    dashArray: '8 4',
    draggable: true,
  },
).bindTooltip('линия, drag').addTo(kd)

polyline(
  [
    [37.606, 55.754],
    [37.618, 55.754],
  ],
  {
    color: '#1d4ed8',
    weight: 3,
  },
).bindTooltip('вторая линия').addTo(kd)

function restyle() {
  line.setStyle({
    color: '#0f766e',
    weight: 6,
    dashArray: undefined,
  })
}
</script>

<template>
  <DemoShell
    title="Линии"
    text="polyline: стиль, порядок отрисовки, drag и addXY"
  >
    <template #toolbar>
      <button
        type="button"
        @click="restyle"
      >сменить стиль</button>
      <button
        type="button"
        @click="line.addXY([37.62, 55.756])"
      >addXY</button>
      <button
        type="button"
        @click="line.bringToFront()"
      >наверх</button>
      <button
        type="button"
        @click="line.bringToBack()"
      >вниз</button>
      <button
        type="button"
        @click="kd.fitBounds(line.getBounds(), { padding: [30, 30] })"
      >fitBounds</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>
