<script setup lang="ts">
import { ref, useId } from 'vue'

import { DOMAIN_LABELS, OUTCOME_LABELS } from '@/entities/analytics'
import type { MessageDomain, MessageOutcome, MessagesQuery } from '@/entities/analytics'
import { Button } from '@/shared/ui'

type MessageFilterValue = Pick<MessagesQuery, 'outcome' | 'domain' | 'q'>

const model = defineModel<MessageFilterValue>({ required: true })

const outcomeId = useId()
const domainId = useId()
const searchId = useId()

// 검색어는 글자마다 요청하지 않게 입력을 따로 들고 있다가 제출할 때 반영한다.
const draft = ref(model.value.q ?? '')

const outcomeOptions = Object.entries(OUTCOME_LABELS) as [MessageOutcome, string][]
const domainOptions = Object.entries(DOMAIN_LABELS) as [MessageDomain, string][]

function update(patch: Partial<MessageFilterValue>) {
  model.value = { ...model.value, ...patch }
}

const fieldClass =
  'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none'
const labelClass = 'text-xs font-medium text-slate-500'
</script>

<template>
  <form
    class="flex flex-wrap items-end gap-3"
    role="search"
    @submit.prevent="update({ q: draft.trim() || undefined })"
  >
    <div class="flex flex-col gap-1">
      <label :for="outcomeId" :class="labelClass">응답 종류</label>
      <select
        :id="outcomeId"
        :class="fieldClass"
        :value="model.outcome ?? ''"
        @change="
          update({
            outcome: (($event.target as HTMLSelectElement).value || undefined) as MessageOutcome,
          })
        "
      >
        <option value="">전체</option>
        <option v-for="[value, label] in outcomeOptions" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </div>

    <div class="flex flex-col gap-1">
      <label :for="domainId" :class="labelClass">도메인</label>
      <select
        :id="domainId"
        :class="fieldClass"
        :value="model.domain ?? ''"
        @change="
          update({
            domain: (($event.target as HTMLSelectElement).value || undefined) as MessageDomain,
          })
        "
      >
        <option value="">전체</option>
        <option v-for="[value, label] in domainOptions" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </div>

    <div class="flex min-w-56 flex-1 flex-col gap-1">
      <label :for="searchId" :class="labelClass">발화 검색</label>
      <input
        :id="searchId"
        v-model="draft"
        type="search"
        placeholder="예: 오사카 호텔"
        :class="fieldClass"
      />
    </div>

    <Button type="submit" size="sm" class="h-9">검색</Button>
  </form>
</template>
