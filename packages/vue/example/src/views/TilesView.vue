<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { EPSG3395CRS, EPSG3857CRS, circle } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import type { KDrawHandle } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const crsName = ref<'EPSG3857' | 'EPSG3395'>('EPSG3857')
const opacity = ref(1)
const kd = shallowRef<KDrawHandle>(createHandle())

function createHandle() {
  const next = useKDraw({
    crs: crsName.value === 'EPSG3395' ? EPSG3395CRS : EPSG3857CRS,
    center: MAP_CENTER,
    zoom: 12,
  })
  const tiles = addOsm(next)
  tiles.setOpacity(opacity.value)
  circle(MAP_CENTER, {
    radius: 400,
    color: '#1d4ed8',
    fillOpacity: 0.15,
  }).addTo(next)
  return next
}

function setCrs(name: 'EPSG3857' | 'EPSG3395') {
  crsName.value = name
  kd.value = createHandle()
}

function setOpacity(value: number) {
  opacity.value = value
  kd.value = createHandle()
}

const hint = computed(() => (
  crsName.value === 'EPSG3395'
    ? 'EPSG3395: тайлы OSM остаются в Web Mercator, круг считается в CRS карты.'
    : 'EPSG3857: обычная веб-карта OSM.'
))
</script>

<template>
  <DemoShell
    title="Тайлы"
    text="tileLayer, прозрачность и системы координат"
  >
    <template #toolbar>
      <button
        type="button"
        :class="{ active: crsName === 'EPSG3857' }"
        @click="setCrs('EPSG3857')"
      >EPSG3857</button>
      <button
        type="button"
        :class="{ active: crsName === 'EPSG3395' }"
        @click="setCrs('EPSG3395')"
      >EPSG3395</button>
      <label>
        opacity
        <input
          :value="opacity"
          type="range"
          min="0.2"
          max="1"
          step="0.1"
          @input="setOpacity(Number(($event.target as HTMLInputElement).value))"
        >
      </label>
    </template>
    <KDraw :key="crsName + opacity" :kd="kd" />
    <template #side>
      <pre>{{ hint }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
