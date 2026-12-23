<script setup lang="ts">
import { circleMarker, polygon, polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
  editable: true,
})
addOsm(kd)

const line = polyline(
  [
    [37.606, 55.748],
    [37.61, 55.75],
    [37.614, 55.751],
  ],
  {
    color: '#1d4ed8',
    weight: 3
  },
).addTo(kd)

polygon(
  [
    [37.612, 55.747],
    [37.617, 55.747],
    [37.615, 55.744],
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.2
  }
).addTo(kd)

circleMarker([37.608, 55.752], {
  radius: 8,
  color: '#e11',
  fillColor: '#fecaca',
}).addTo(kd)

function start(kind: 'line' | 'poly' | 'marker') {
  kd.whenReady(() => {
    if (kind === 'line') {
      kd.editTools?.startPolyline()
    }
    if (kind === 'poly') {
      kd.editTools?.startPolygon()
    }
    if (kind === 'marker') {
      kd.editTools?.startMarker()
    }
  })
}

function toggleLine() {
  line.toggleEdit()
}
</script>

<template>
  <DemoShell
    title="Редактирование"
    text="editable: true, рисование editTools и правка вершин"
  >
    <template #toolbar>
      <button
        type="button"
        @click="start('line')"
      >polyline</button>
      <button
        type="button"
        @click="start('poly')"
      >polygon</button>
      <button
        type="button"
        @click="start('marker')"
      >marker</button>
      <button
        type="button"
        @click="kd.editTools?.stopDrawing()"
      >stop</button>
      <button
        type="button"
        @click="toggleLine"
      >toggleEdit линии</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>