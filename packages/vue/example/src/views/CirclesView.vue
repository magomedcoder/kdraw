<script setup lang="ts">
import { circle, circleMarker } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

const ring = circle(MAP_CENTER, {
  radius: 180,
  color: '#7c3aed',
  fillOpacity: 0.08,
  draggable: true,
}).bindTooltip('circle 180 м').addTo(kd)

const point = circleMarker(MAP_CENTER, {
  radius: 7,
  color: '#111',
  fillColor: '#fff',
}).bindTooltip('circleMarker 7 px').addTo(kd)
</script>

<template>
  <DemoShell
    title="Круги"
    text="circle в метрах и circleMarker в пикселях"
  >
    <template #toolbar>
      <button
        type="button"
        @click="ring.setRadius(260)"
      >радиус 260 м</button>
      <button
        type="button"
        @click="ring.setStyle({ radius: ring.getRadius(), fillOpacity: 0.2 })"
      >заливка круга</button>
      <button
        type="button"
        @click="point.setRadius(12)"
      >маркер 12 px</button>
      <button
        type="button"
        @click="kd.fitBounds(ring.getBounds(), { padding: [30, 30] })"
      >fitBounds</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>
