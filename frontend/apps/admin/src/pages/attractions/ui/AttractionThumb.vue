<script setup lang="ts">
interface Props {
  src: string | null
}

defineProps<Props>()
</script>

<template>
  <!-- 이름이 바로 옆에 있어 사진은 장식이다(alt=""). -->
  <img
    v-if="src"
    :src="src"
    alt=""
    loading="lazy"
    class="h-10 w-10 shrink-0 rounded-lg bg-slate-100 object-cover"
  />
  <span
    v-else
    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400"
  >
    사진 없음
  </span>
</template>
