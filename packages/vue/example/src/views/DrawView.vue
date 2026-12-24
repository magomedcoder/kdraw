<script setup lang="ts">
import { shallowRef } from 'vue'
import { LabelText, polygon, polyline, rectangle, SimpleCRS } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import type { KDrawHandle } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'

const collision = shallowRef(true)
const kd = shallowRef<KDrawHandle>(createHandle())

function createHandle() {
  const next = useKDraw({
    crs: SimpleCRS,
    center: [20, 0],
    zoom: 0,
    minZoom: -2,
    maxZoom: 2,
    renderer: new LabelText({
      collisionFlg: collision.value,
    }),
  })

  polyline(
    [
      [0, 0],
      [80, 40],
    ],
    {
      color: '#1d4ed8',
      weight: 3,
      text: 'Магистраль',
      textColor: '#0f172a',
      textSize: 13,
    },
  ).addTo(next)

  polyline(
    [
      [0, 20],
      [80, 20],
    ],
    {
      color: '#b45309',
      weight: 3,
      text: 'Параллель',
    },
  ).addTo(next)

  rectangle(
    [
      [-80, -40],
      [-20, 20],
    ],
    {
      color: '#0f766e',
      fillOpacity: 0.15,
      text: 'План',
    },
  ).addTo(next)

  polygon(
    [
      [10, -30],
      [50, -30],
      [40, -5],
    ],
    {
      color: '#0f766e',
      fillOpacity: 0.2,
      text: 'Участок',
    },
  ).addTo(next)

  return next
}

function toggleCollision() {
  collision.value = !collision.value
  kd.value = createHandle()
}
</script>

<template>
  <DemoShell
    title="Схема"
    text="SimpleCRS, LabelText, подписи path и collision"
  >
    <template #toolbar>
      <button
        type="button"
        :class="{ active: collision }"
        @click="toggleCollision"
      >collision {{ collision ? 'on' : 'off' }}</button>
    </template>
    <KDraw :key="String(collision)" :kd="kd" />
  </DemoShell>
</template>

<style scoped></style>
