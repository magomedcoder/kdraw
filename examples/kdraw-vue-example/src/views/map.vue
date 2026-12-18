<script setup lang="ts">
import { ref } from 'vue'
import * as kdraw from 'kdraw'
import { useKDraw } from 'kdraw-vue'

const el = ref<HTMLElement | null>(null)

useKDraw(el, {
  center: [55.75, 37.61],
  zoom: 13,
  minZoom: 2,
  maxZoom: 18,
  editable: true,
  contextmenu: true,
  onReady(kd) {
    kdraw.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(kd)

    kdraw.marker([55.75, 37.61], {
      draggable: true,
      title: 'KDraw',
    })
      .bindPopup('Маркер (draggable)')
      .addTo(kd)

    kdraw.circleMarker([55.752, 37.618], {
      radius: 8,
      color: '#e11',
      fillColor: '#e11',
      fillOpacity: 0.85,
    })
      .bindTooltip('circleMarker')
      .addTo(kd)

    kdraw.polyline(
      [
        [55.745, 37.60],
        [55.75, 37.61],
        [55.755, 37.625],
      ],
      {
        color: '#e11',
        weight: 3,
      },
    )
      .bindPopup('Polyline')
      .addTo(kd)

    kdraw.polygon(
      [
        [55.748, 37.605],
        [55.748, 37.615],
        [55.742, 37.615],
        [55.742, 37.605],
      ],
      {
        color: '#06c',
        fillColor: '#06c',
        fillOpacity: 0.2,
      },
    )
      .bindPopup('Polygon')
      .addTo(kd)

    kdraw.rectangle(
      [
        [55.753, 37.62],
        [55.758, 37.63],
      ],
      {
        color: '#0a7',
        fillOpacity: 0.15,
      },
    )
      .bindPopup('Rectangle')
      .addTo(kd)

    kdraw.circle([55.746, 37.622], {
      radius: 350,
      color: '#7c3aed',
      fillColor: '#7c3aed',
      fillOpacity: 0.15,
      weight: 2,
    })
      .bindPopup('Circle (350 м)')
      .addTo(kd)
  },
})
</script>

<template>
  <div ref="el"</div>
</template>

<style scoped>

</style>
