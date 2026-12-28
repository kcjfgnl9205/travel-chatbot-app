<script setup lang="ts">
import { RouterView } from 'vue-router'

import { ModalHost, Toaster } from '@/shared/ui'
import { SiteFooter } from '@/widgets/site-footer'
import { SiteHeader } from '@/widgets/site-header'
</script>

<template>
  <!-- Column layout so the footer sits at the bottom even on short pages. -->
  <div class="flex min-h-screen flex-col">
    <SiteHeader />

    <main class="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
      <RouterView />
    </main>

    <SiteFooter />

    <!-- 앱 전체에서 하나씩만 둔다. 띄우는 쪽은 `useToast()`·`useModal()` 을 부른다. -->
    <Toaster />
    <ModalHost />
  </div>
</template>
