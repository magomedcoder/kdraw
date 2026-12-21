<script setup lang="ts">
import { CRS, LabelText, polyline } from '@kdraw/core'
import { KDraw, useKDraw } from '@kdraw/vue'

const kd = useKDraw({
  crs: CRS.Simple,
  center: [0, 0],
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new LabelText({
    collisionFlg: false,
  }),
})

polyline(
  [
    [10, 10],
    [100, 100],
  ],
).addTo(kd)
</script>

<template>
  <KDraw :kd="kd" class="kdraw-container" />
</template>
