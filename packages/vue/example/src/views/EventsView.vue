<script setup lang="ts">
import { ref } from 'vue'
import { circleMarker, polygon, polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
})
addOsm(kd)

const log = ref('наведите, кликните или перетащите слой')

function write(text: string) {
  log.value = text
}

const line = polyline(
  [
    [37.604, 55.748],
    [37.61, 55.75],
    [37.616, 55.752],
  ],
  {
    color: '#1d4ed8',
    weight: 4,
    draggable: true,
  },
).bindPopup('polyline').addTo(kd)

const area = polygon(
  [
    [37.606, 55.746],
    [37.613, 55.746],
    [37.610, 55.742],
  ],
  {
    color: '#0f766e',
    fillOpacity: 0.22,
  },
).bindTooltip('polygon hover').addTo(kd)

const point = circleMarker([37.618, 55.751], {
  radius: 9,
  color: '#b45309',
  fillColor: '#fdba74',
  draggable: true,
}).bindPopup('circleMarker').addTo(kd)

kd.on('click', (event) => {
  const xy = event.xy as { x: number, y: number }
  write(`map click ${xy.x.toFixed(5)}, ${xy.y.toFixed(5)}`)
})

line.on('mouseover', () => write('polyline mouseover'))
line.on('click', () => write('polyline click'))
line.on('dragend', (event) => {
  const xy = event.xy as { 
    x: number
    y: number
  } | undefined
  write(xy ? `polyline dragend ${xy.x.toFixed(5)}, ${xy.y.toFixed(5)}` : 'polyline dragend')
})
line.on('popupopen', () => write('polyline popupopen'))

area.on('mouseover', () => write('polygon mouseover'))
area.on('mouseout', () => write('polygon mouseout'))
area.on('click', () => write('polygon click'))

point.on('click', () => write('circleMarker click'))
point.on('dragend', () => write('circleMarker dragend'))
point.on('popupopen', () => write('circleMarker popupopen'))
</script>

<template>
  <DemoShell
    title="События"
    text="click, hover, dragend и popupopen на карте и слоях"
  >
    <KDraw :kd="kd" />
    <template #side>
      <strong>Последнее событие</strong>
      <pre>{{ log }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
