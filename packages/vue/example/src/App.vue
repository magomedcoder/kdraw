<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { demos } from './demos'

const route = useRoute()
</script>

<template>
  <div class="app">
    <nav class="nav">
      <RouterLink class="brand" to="/">KDraw</RouterLink>
      <p class="nav-lead">Примеры использования библиотеки</p>
      <a
        class="nav-repo"
        href="https://github.com/magomedcoder/kdraw"
        target="_blank"
        rel="noreferrer"
      >
        github.com/magomedcoder/kdraw
      </a>
      <RouterLink
        v-for="item in demos"
        :key="item.path"
        :to="item.path"
        :class="{ active: route.path === item.path }"
      >
        {{ item.title }}
      </RouterLink>
    </nav>
    <main class="main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped></style>