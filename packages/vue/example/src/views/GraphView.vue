<script setup lang="ts">
import { ref } from 'vue'
import { CRS, LabelText, createDocument } from '@kdraw/core'
import { mountGraphScene } from '@kdraw/core/graph'
import type { GraphMountHost } from '@kdraw/core/graph'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'

const kd = useKDraw({
  crs: CRS.Simple,
  center: [180, 80],
  zoom: -1,
  renderer: new LabelText({
    collisionFlg: false,
  }),
})

const log = ref('перетащите ноду или кликните порт')
const layers = createDocument([]).addTo(kd)

kd.whenReady(() => {
  mountGraphScene(
    layers as unknown as GraphMountHost,
    {
      nodes: [
        {
          id: 'src',
          x: 40,
          y: 40,
          width: 170,
          height: 64,
          visual: {
            label: 'Источник',
            badge: 'IN',
            outPorts: [
              {
                key: 'out',
                name: 'out'
              }
            ]
          }
        },
        {
          id: 'dst',
          x: 280,
          y: 120,
          width: 170,
          height: 64,
          visual: {
            label: 'Приёмник',
            badge: 'OUT',
            inPorts: [
              {
                key: 'in',
                name: 'in'
              }
            ]
          }
        }
      ],
      edges: [
        {
          id: 'e1',
          source: 'src',
          target: 'dst',
          sourceOffset: {
            x: 170,
            y: 32
          },
          targetOffset: {
            x: 0,
            y: 32
          }
        }
      ],
    },
    {
      onPortClick: (id, port) => {
        log.value = `порт ${id}:${port}`
      },
      onNodeDragEnd: (id, pos) => {
        log.value = `нода ${id} -> ${Math.round(pos.x)}, ${Math.round(pos.y)}`
      },
    }
  )
})
</script>

<template>
  <DemoShell
    title="Graph"
    text="@kdraw/core/graph: ноды, порты, ортогональные рёбра"
  >
    <KDraw :kd="kd" />
    <template #side>
      <pre>{{ log }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>