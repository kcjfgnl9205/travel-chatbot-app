<script setup lang="ts">
import { Button } from '@/shared/ui'

import { useCounterStore } from '../model/useCounterStore'

const counter = useCounterStore()
</script>

<template>
  <div class="flex items-center gap-4">
    <p>
      count: <strong>{{ counter.count }}</strong> (double: {{ counter.doubleCount }})
    </p>
    <Button @click="counter.increment()">Increment</Button>
  </div>
</template>
