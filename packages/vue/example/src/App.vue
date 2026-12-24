<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { demoGroups, demos } from './demos'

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
      <template
        v-for="group in demoGroups"
        :key="group"
      >
        <p class="nav-group">{{ group }}</p>
        <RouterLink
          v-for="item in demos.filter((demo) => demo.group === group)"
          :key="item.path"
          :to="item.path"
          :class="{ active: route.path === item.path }"
        >
          {{ item.title }}
        </RouterLink>
      </template>
    </nav>
    <main class="main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped></style>
