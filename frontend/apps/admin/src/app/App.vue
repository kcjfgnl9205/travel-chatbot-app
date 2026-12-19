<script setup lang="ts">
// The admin app is full-bleed: the layout (header + sidebar + content) lives in the
// `admin-layout` widget, mounted by the protected route. Login renders standalone.
import { RouterView } from 'vue-router'

import { ModalHost, Toaster } from '@/shared/ui'
</script>

<template>
  <RouterView />

  <!-- 앱 전체에서 하나씩만 둔다. 띄우는 쪽은 `useToast()`·`useModal()` 을 부른다. -->
  <Toaster />
  <ModalHost />
</template>
