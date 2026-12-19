<script setup lang="ts">
import { Badge } from '@/shared/ui'

interface Row {
  id: number
  name: string
  email: string
  role: string
  status: 'active' | 'inactive'
}

const users: Row[] = [
  { id: 1, name: '김철수', email: 'chulsoo@example.com', role: '관리자', status: 'active' },
  { id: 2, name: '이영희', email: 'younghee@example.com', role: '편집자', status: 'active' },
  { id: 3, name: '박민수', email: 'minsoo@example.com', role: '뷰어', status: 'inactive' },
]
</script>

<template>
  <section class="space-y-6">
    <div class="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table class="w-full text-left text-sm">
        <thead class="border-b border-slate-200 text-slate-500">
          <tr>
            <th class="px-4 py-3 font-medium">이름</th>
            <th class="px-4 py-3 font-medium">이메일</th>
            <th class="px-4 py-3 font-medium">역할</th>
            <th class="px-4 py-3 font-medium">상태</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="user in users" :key="user.id">
            <td class="px-4 py-3 font-medium text-slate-900">
              {{ user.name }}
            </td>
            <td class="px-4 py-3 text-slate-600">{{ user.email }}</td>
            <td class="px-4 py-3 text-slate-600">{{ user.role }}</td>
            <td class="px-4 py-3">
              <Badge :variant="user.status === 'active' ? 'success' : 'neutral'">
                {{ user.status === 'active' ? '활성' : '비활성' }}
              </Badge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
