<script setup lang="ts">
import { circleMarker, createDocument, featureGroup, geoJSON, imageOverlay, layerGroup, polygon, polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm, overlaySvg } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 13,
})
addOsm(kd)

const group = layerGroup().addTo(kd)
group.addLayer(circleMarker(
  [37.606, 55.752],
  {
    radius: 7,
    color: '#e11',
    fillColor: '#e11'
  }
))
group.addLayer(circleMarker(
  [37.608, 55.753],
  {
    radius: 7,
    color: '#e11',
    fillColor: '#e11'
  }
))

const features = featureGroup([
  polyline(
    [
      [37.61, 55.75], 
      [37.616, 55.753]],
    {
    
      color: '#1d4ed8',
      weight: 3
    }
    ),
  polygon(
    [
      [37.612, 55.746], 
      [37.618, 55.746], 
      [37.615, 55.743]
    ],
    {
      color: '#1d4ed8',
      fillOpacity: 0.2
    }
  )
]).addTo(kd)

const doc = createDocument().addTo(kd)
doc.addObject(circleMarker(
  [37.62, 55.75],
  {
    radius: 8,
    color: '#0f766e',
    fillColor: '#99f6e4'
  }
))

geoJSON({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'GeoJSON line'
      },
      geometry: {
        type: 'LineString',
        coordinates: [
          [37.604, 55.749], 
          [37.61, 55.747]
        ]
      },
    },
    {
      type: 'Feature',
      properties: { 
        name: 'GeoJSON point'
      },
      geometry: {
        type: 'Point',
        coordinates: [37.604, 55.749]
      },
    },
  ],
}, {
  style: () => ({
    color: '#b45309', 
    weight: 3
  }),
  pointToLayer: (_feature, xy) => circleMarker(xy, {
    radius: 6,
    color: '#b45309',
    fillColor: '#fdba74'
  }),
  onEachFeature: (feature, layer) => {
    layer.bindPopup(String(feature.properties?.name ?? 'GeoJSON'))
  },
}).addTo(kd)

const overlay = imageOverlay(
  overlaySvg('overlay', '#1d4ed8'),
  [
    [37.618, 55.741],
    [37.626, 55.745]
  ],
  {
    opacity: 0.75,
    interactive: true
  },
).addTo(kd)

function fitFeatures() {
  kd.fitBounds(features.getBounds(), {
    padding: [30, 30]
  })
}

function toggleOverlay() {
  overlay.setOpacity(overlay.getElement()?.style.opacity === '0.3' ? 0.75 : 0.3)
}
</script>

<template>
  <DemoShell
    title="Группы и данные"
    text="layerGroup, featureGroup, Document, GeoJSON и imageOverlay"
  >
    <template #toolbar>
      <button
        type="button"
        @click="fitFeatures"
      >fitBounds группы</button>
      <button
        type="button"
        @click="features.setStyle({ color: '#7c3aed' })"
      >стиль группы</button>
      <button
        type="button"
        @click="toggleOverlay"
      >opacity overlay</button>
      <button
        type="button"
        @click="group.clearLayers()"
      >очистить layerGroup</button>
    </template>
    <KDraw :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>