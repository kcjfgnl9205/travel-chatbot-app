<script setup lang="ts">
import { latestUpdated } from '@/entities/bot-message'
import type { BotMessageEntry, BotMessageGroup } from '@/entities/bot-message'
import { formatDateTime } from '@/shared/lib'
import { Badge } from '@/shared/ui'

interface Props {
  groups: BotMessageGroup[]
  selectedId?: string
}

withDefaults(defineProps<Props>(), { selectedId: undefined })
const emit = defineEmits<{ select: [id: string] }>()

const customized = (entry: BotMessageEntry) => entry.messages.some((m) => m.customized)
const preview = (entry: BotMessageEntry) => entry.messages.map((m) => m.preview).join('\n')
</script>

<template>
  <nav aria-label="봇 문구 목록" class="space-y-5">
    <section v-for="group in groups" :key="group.name">
      <h2 class="mb-2 px-1 text-xs font-semibold text-slate-400">{{ group.name }}</h2>
      <ul class="space-y-1.5">
        <li v-for="entry in group.entries" :key="entry.id">
          <button
            type="button"
            :aria-current="entry.id === selectedId ? 'true' : undefined"
            :class="[
              'w-full rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none',
              entry.id === selectedId
                ? 'border-emerald-300 bg-emerald-50/60'
                : 'border-slate-200 bg-white hover:bg-slate-50',
            ]"
            @click="emit('select', entry.id)"
          >
            <span class="flex items-center gap-2">
              <span class="truncate text-sm font-medium text-slate-900">{{ entry.label }}</span>
              <Badge v-if="customized(entry)" size="sm" variant="primary">수정됨</Badge>
            </span>
            <span class="mt-0.5 block truncate text-xs text-slate-400">
              {{ entry.messages[0]?.when }}
            </span>
            <span class="mt-1.5 line-clamp-2 block text-sm whitespace-pre-line text-slate-600">{{
              preview(entry)
            }}</span>
            <span
              v-if="customized(entry) && latestUpdated(entry.messages)"
              class="mt-1 block text-xs text-slate-400"
            >
              {{ latestUpdated(entry.messages)?.updatedBy ?? '—' }} ·
              {{ formatDateTime(latestUpdated(entry.messages)?.updatedAt) }}
            </span>
          </button>
        </li>
      </ul>
    </section>
  </nav>
</template>
