<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { useLoginMutation } from '@/features/auth'
import { AppRoute } from '@/shared/config/routes'
import { Button, Input } from '@/shared/ui'

const router = useRouter()
const { mutateAsync: login, isPending } = useLoginMutation()

const email = ref('')
const password = ref('')
const error = ref('')

async function onSubmit() {
  error.value = ''
  try {
    await login({ email: email.value.trim(), password: password.value })
    await router.push(AppRoute.Dashboard)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '로그인에 실패했습니다.'
  }
}
</script>

<template>
  <div class="grid min-h-screen bg-white lg:grid-cols-2">
    <!-- 브랜드 패널 (lg 이상) — 장식이라 스크린리더에서 숨긴다 -->
    <div
      class="relative hidden overflow-hidden bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-12 text-white lg:flex lg:flex-col lg:justify-between"
      aria-hidden="true"
    >
      <div class="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
      <div class="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-teal-300/20 blur-3xl" />

      <div class="relative flex items-center gap-3">
        <span
          class="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5">
            <path
              d="M3.105 2.288a.75.75 0 0 0-.826.95l1.414 4.926A1.5 1.5 0 0 0 5.135 9.25h6.115a.75.75 0 0 1 0 1.5H5.135a1.5 1.5 0 0 0-1.442 1.086l-1.414 4.926a.75.75 0 0 0 .826.95 28.897 28.897 0 0 0 15.293-7.155.75.75 0 0 0 0-1.114A28.897 28.897 0 0 0 3.105 2.288Z"
            />
          </svg>
        </span>
        <span class="text-lg font-bold tracking-tight">Travel Bot</span>
      </div>

      <div class="relative space-y-3">
        <p class="text-3xl leading-snug font-bold tracking-tight">
          여행 챗봇의 대화와 추천을<br />한 곳에서 관리하세요
        </p>
        <p class="text-emerald-100">통계 · 대화 로그 · 관광지 관리</p>
      </div>
    </div>

    <!-- 로그인 폼 -->
    <div class="flex items-center justify-center bg-slate-50 p-6 lg:bg-white">
      <form
        class="w-full max-w-sm space-y-8 rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm lg:border-0 lg:p-0 lg:shadow-none"
        @submit.prevent="onSubmit"
      >
        <div class="space-y-2">
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">관리자 로그인</h1>
          <p class="text-sm text-slate-500">관리자 계정의 이메일로 로그인하세요.</p>
        </div>

        <div class="space-y-4">
          <Input
            v-model="email"
            label="이메일"
            type="email"
            placeholder="admin@example.com"
            autocomplete="username"
          />
          <Input
            v-model="password"
            label="비밀번호"
            type="password"
            autocomplete="current-password"
            :error="error"
          />
        </div>

        <Button type="submit" size="lg" class="w-full" :disabled="isPending">
          {{ isPending ? '로그인 중…' : '로그인' }}
        </Button>
      </form>
    </div>
  </div>
</template>
