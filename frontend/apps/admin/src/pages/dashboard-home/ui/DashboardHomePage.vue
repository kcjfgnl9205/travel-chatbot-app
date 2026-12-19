<script setup lang="ts">
const stats = [
  { label: '전체 사용자', value: '1,284' },
  { label: '활성 세션', value: '312' },
  { label: '오늘 가입', value: '27' },
  { label: '미처리 문의', value: '5' },
]
</script>

<template>
  <section class="space-y-6">
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div
        v-for="stat in stats"
        :key="stat.label"
        class="rounded-lg border border-slate-200 bg-white p-5"
      >
        <p class="text-sm text-slate-500">{{ stat.label }}</p>
        <p class="mt-1 text-2xl font-bold text-slate-900">{{ stat.value }}</p>
      </div>
    </div>
  </section>
</template>
