<script setup lang="ts">
import type { Scenario } from '@/entities/v2-scenario'
import { KakaoChat } from '@/widgets/kakao-chat'

interface Props {
  scenario: Scenario
}

defineProps<Props>()
</script>

<template>
  <article class="space-y-2.5">
    <header>
      <h3 class="text-sm font-semibold text-slate-900">{{ scenario.title }}</h3>
      <p v-if="scenario.why" class="mt-0.5 text-sm text-slate-500">{{ scenario.why }}</p>
    </header>
    <KakaoChat :utterance="scenario.utterance" :reply="scenario.reply" />
  </article>
</template>
