<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { PolygonDrawController, Ruler, circleMarker, polygon, polyline } from '@kdraw/core'
import type { Viewport } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
  editable: true,
  contextmenu: true,
  contextmenuItems: [
    {
      text: 'Маркер здесь',
      callback: (event) => {
        circleMarker(event.xy as [number, number], {
          radius: 7,
          color: '#1d4ed8',
          fillColor: '#93c5fd'
        }).addTo(kd)
      },
    },
    {
      separator: true
    },
    {
      text: 'Закрыть',
      callback: () => kd.contextmenu?.hide()
    }
  ],
})
addOsm(kd)

const status = ref('ПКМ по карте открывает меню')
let ruler: Ruler | null = null
let drawer: PolygonDrawController | null = null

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

kd.whenReady(() => {
  const map = kd as unknown as Viewport
  ruler = new Ruler(map, {
    getColor: () => '#9f1239'
  })
  drawer = new PolygonDrawController({
    map,
    style: {
      color: '#1d4ed8',
      fillColor: '#93c5fd',
      fillOpacity: 0.35
    },
    onStateChange: (state) => {
      status.value = `draw ${state.mode} / ${state.phase}`
    },
  })
})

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

function toggleRuler() {
  if (!ruler) return
  ruler.show(true)
  status.value = 'линейка: кликайте по карте, Esc скрывает'
}

function startDraw(mode: 'brush' | 'rectangle') {
  drawer?.setMode(mode)
}

onBeforeUnmount(() => {
  ruler?.show(false)
  drawer?.destroy()
})
</script>

<template>
  <DemoShell
    title="Инструменты"
    text="Правка геометрии, линейка, контур и контекстное меню"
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
        @click="line.toggleEdit()"
      >toggleEdit линии</button>
      <button
        type="button"
        @click="toggleRuler"
      >линейка</button>
      <button
        type="button"
        @click="ruler?.startAnotherLine()"
      >ещё линия</button>
      <button
        type="button"
        @click="ruler?.show(false)"
      >скрыть линейку</button>
      <button
        type="button"
        @click="startDraw('brush')"
      >кисть</button>
      <button
        type="button"
        @click="startDraw('rectangle')"
      >прямоугольник</button>
      <button
        type="button"
        @click="drawer?.undoLastVertex()"
      >undo</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <pre>{{ status }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
