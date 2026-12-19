<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { AppRoute } from '@/shared/config/routes'
import { useAuthStore } from '@/shared/stores'
import { Button, Input } from '@/shared/ui'

const router = useRouter()
const auth = useAuthStore()

const id = ref('')
const password = ref('')
const error = ref('')
const pending = ref(false)

async function onSubmit() {
  error.value = ''
  pending.value = true
  try {
    await auth.login(id.value, password.value)
    await router.push(AppRoute.Dashboard)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '로그인에 실패했습니다.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-slate-50 p-4">
    <form
      class="w-full max-w-sm space-y-6 rounded-xl border border-slate-200 bg-white p-8 shadow-sm"
      @submit.prevent="onSubmit"
    >
      <div class="space-y-1 text-center">
        <h1 class="text-xl font-bold text-slate-900">관리자 로그인</h1>
        <p class="text-sm text-slate-500">데모 계정: admin / admin</p>
      </div>

      <div class="space-y-4">
        <Input v-model="id" label="아이디" placeholder="admin" autocomplete="username" />
        <Input
          v-model="password"
          label="비밀번호"
          type="password"
          placeholder="admin"
          autocomplete="current-password"
          :error="error"
        />
      </div>

      <Button type="submit" class="w-full" :disabled="pending">
        {{ pending ? '로그인 중…' : '로그인' }}
      </Button>
    </form>
  </div>
</template>
