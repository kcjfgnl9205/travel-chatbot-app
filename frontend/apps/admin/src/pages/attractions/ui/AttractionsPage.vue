<script setup lang="ts">
import AttractionListCard from './AttractionListCard.vue'
import AttractionStatsCard from './AttractionStatsCard.vue'
</script>

<template>
  <section class="grid grid-cols-1 gap-4 xl:grid-cols-2">
    <AttractionListCard />
    <AttractionStatsCard />
  </section>
</template>
