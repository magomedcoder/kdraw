<script setup lang="ts">
import { circleMarker, popup, tooltip } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { asMap } from '../lib/host'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

circleMarker(MAP_CENTER, {
  radius: 8,
  color: '#1d4ed8',
  fillColor: '#93c5fd',
})
  .bindPopup('Popup на circleMarker')
  .bindTooltip('наведите курсор', { sticky: true })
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
    title="Popup и tooltip"
    text="bindPopup / bindTooltip на слое и отдельные overlay на координатах"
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