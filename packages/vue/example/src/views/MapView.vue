<script setup lang="ts">
import { Marker, circle, circleMarker, createMarkerItem, polygon, polyline, popup, rectangle, tooltip } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { asMap } from '../lib/host'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 13,
  minZoom: 2,
  maxZoom: 18,
  editable: true,
  contextmenu: true,
})

addOsm(kd)

const pins = new Marker().addTo(kd)
pins.addMarker(createMarkerItem({
  xy: MAP_CENTER,
  shape: 'circle',
  radius: 7,
  color: '#1d4ed8',
  fillColor: '#3b82f6',
  label: 'KDraw',
  draggable: true,
  tooltip: 'Маркер (draggable)',
}))

circleMarker([37.618, 55.752], {
  radius: 8,
  color: '#e11',
  fillColor: '#e11',
  fillOpacity: 0.85,
})
  .bindTooltip('circleMarker')
  .addTo(kd)

polyline(
  [
    [37.60, 55.745],
    [37.61, 55.75],
    [37.625, 55.755],
  ],
  {
    color: '#e11',
    weight: 3
  },
)
  .bindPopup('Polyline')
  .addTo(kd)

polygon(
  [
    [37.605, 55.748],
    [37.615, 55.748],
    [37.615, 55.742],
    [37.605, 55.742],
  ],
  {
    color: '#06c',
    fillColor: '#06c',
    fillOpacity: 0.2
  },
)
  .bindPopup('Polygon')
  .addTo(kd)

rectangle(
  [
    [37.62, 55.753],
    [37.63, 55.758],
  ],
  {
    color: '#0a7',
    fillOpacity: 0.15
  },
)
  .bindPopup('Rectangle')
  .addTo(kd)

circle([37.622, 55.746], {
  radius: 350,
  color: '#7c3aed',
  fillColor: '#7c3aed',
  fillOpacity: 0.15,
  weight: 2,
})
  .bindPopup('Circle (350 м)')
  .addTo(kd)

function openPopup() {
  popup({ maxWidth: 240 })
    .setContent('Свободный popup')
    .setXY([37.614, 55.752])
    .openOn(asMap(kd))
}

function openTooltip() {
  tooltip({ direction: 'top' })
    .setContent('Свободный tooltip')
    .setXY([37.606, 55.748])
    .openOn(asMap(kd))
}
</script>

<template>
  <DemoShell
    title="Карта"
    text="OSM, Marker, path-слои, popup и tooltip"
  >
    <template #toolbar>
      <button
        type="button"
        @click="kd.openPopup('Popup карты', MAP_CENTER)"
      >openPopup</button>
      <button
        type="button"
        @click="kd.openTooltip('Tooltip карты', [37.612, 55.75])"
      >openTooltip</button>
      <button
        type="button"
        @click="openPopup"
      >popup()</button>
      <button
        type="button"
        @click="openTooltip"
      >tooltip()</button>
      <button
        type="button"
        @click="kd.closePopup(); kd.closeTooltip()"
      >закрыть</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>
