<script setup lang="ts">
import { ref } from 'vue'
import { LabelText, Marker, SimpleCRS, createMarkerItem, imageOverlay, polygon, polyline, rectangle } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { overlaySvg } from '../lib/map'

const kd = useKDraw({
  crs: SimpleCRS,
  center: [120, -80],
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new LabelText({
    collisionFlg: true,
  }),
})

imageOverlay(
  overlaySvg('план', '#334155'),
  [
    [0, 0],
    [240, -160],
  ],
  {
    opacity: 0.9,
  },
).addTo(kd)

rectangle(
  [
    [16, -16],
    [110, -74],
  ],
  {
    color: '#38bdf8',
    fillOpacity: 0.18,
    text: 'Зал',
  },
).addTo(kd)

polygon(
  [
    [126, -20],
    [220, -20],
    [220, -90],
    [170, -90],
    [170, -50],
    [126, -50],
  ],
  {
    color: '#f59e0b',
    fillOpacity: 0.2,
    text: 'Склад',
  },
).addTo(kd)

polyline(
  [
    [110, -44],
    [126, -44],
  ],
  {
    color: '#e2e8f0',
    weight: 4,
    text: 'проход',
  },
).addTo(kd)

const pins = new Marker().addTo(kd)
pins.addMarker(createMarkerItem({
  xy: [48, -42],
  shape: 'circle',
  radius: 6,
  color: '#1d4ed8',
  fillColor: '#93c5fd',
  label: 'щит',
  tooltip: 'щит',
}))
pins.addMarker(createMarkerItem({
  xy: [188, -58],
  shape: 'square',
  radius: 6,
  color: '#b45309',
  fillColor: '#fdba74',
  label: 'стойка',
  tooltip: 'стойка',
}))

const log = ref('кликните комнату или маркер')

kd.on('click', () => {
  log.value = `zoom ${Number(kd.getZoom()).toFixed(2)} center ${kd.getCenter().toString()}`
})
</script>

<template>
  <DemoShell
    title="План"
    text="SimpleCRS: подложка, комнаты, проход и маркеры"
  >
    <template #toolbar>
      <button
        type="button"
        @click="kd.fitBounds([[0, 0], [240, -160]], { padding: [24, 24] })"
      >fit план</button>
      <button
        type="button"
        @click="kd.setView([120, -80], 0)"
      >сброс</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <pre>{{ log }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
