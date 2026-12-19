<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { AppRoute } from '@/shared/config/routes'

const { t } = useI18n({ useScope: 'global' })

// Evaluated once at setup — the copyright year does not need to react to anything.
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-slate-200 bg-slate-50">
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-3 px-6 py-6 text-sm text-slate-500 sm:flex-row sm:items-center"
    >
      <p>© {{ year }} {{ t('common.appName') }}. {{ t('footer.rights') }}</p>

      <nav class="flex gap-4 sm:ml-auto" :aria-label="t('footer.label')">
        <RouterLink :to="AppRoute.About" class="transition hover:text-slate-700">
          {{ t('footer.about') }}
        </RouterLink>
      </nav>
    </div>
  </footer>
</template>
