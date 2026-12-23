<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { PolygonDrawController, Ruler, circleMarker } from '@kdraw/core'
import type { Viewport } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'
import { MAP_CENTER, addOsm } from '../lib/map'

const kd = useKDraw({
  center: MAP_CENTER,
  zoom: 14,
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
    title="Линейка и контур"
    text="Ruler, PolygonDrawController и контекстное меню карты"
  >
    <template #toolbar>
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