<script setup lang="ts">
import { circle, circleMarker, polygon, polyline, rectangle } from '@kdraw/core'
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
    draggable: true
  },
).bindTooltip('polyline, drag').addTo(kd)

polygon(
  [
    [37.606, 55.746],
    [37.612, 55.746],
    [37.612, 55.742],
    [37.606, 55.742],
  ],
  {
    color: '#1d4ed8',
    fillOpacity: 0.2
  },
).addTo(kd)

rectangle(
  [
    [37.614, 55.748],
    [37.62, 55.752],
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.15
  },
).addTo(kd)

const ring = circle([37.61, 55.75], {
  radius: 180,
  color: '#7c3aed',
  fillOpacity: 0.08,
  draggable: true,
}).bindTooltip('circle 180 м').addTo(kd)

circleMarker([37.61, 55.75], {
  radius: 7,
  color: '#111',
  fillColor: '#fff',
}).addTo(kd)

function restyle() {
  line.setStyle({
    color: '#0f766e',
    weight: 6,
    dashArray: undefined
  })
  ring.setStyle({
    radius: ring.getRadius(),
    fillOpacity: 0.2
  })
}

function bring() {
  line.bringToFront()
}
</script>

<template>
  <DemoShell
    title="Path"
    text="Все базовые path-слои, стиль, порядок отрисовки и drag"
  >
    <template #toolbar>
      <button
        type="button"
        @click="restyle"
      >сменить стиль</button>
      <button
        type="button"
        @click="bring"
      >polyline наверх</button>
      <button
        type="button"
        @click="ring.setRadius(260)"
      >радиус 260 м</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>