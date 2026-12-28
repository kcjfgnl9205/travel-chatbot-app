<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { AppRoute } from '@/shared/config/routes'
import { LOCALE_LABELS, SUPPORTED_LOCALES, setLocale, type Locale } from '@/shared/i18n'
import { Select } from '@/shared/ui'

const { t, locale } = useI18n({ useScope: 'global' })

// Locale switcher built from the shared Select. Options are the supported locales
// with their native labels; persistence/<html lang> is handled by the i18n watcher.
const localeOptions = SUPPORTED_LOCALES.map((code) => ({ label: LOCALE_LABELS[code], value: code }))

const navLinkClass = 'rounded px-3 py-1 text-emerald-700 transition hover:bg-emerald-500/10'
const navActiveClass = 'font-semibold text-emerald-600'
</script>

<template>
  <header class="border-b border-slate-200 bg-white">
    <div class="mx-auto flex w-full max-w-7xl items-center gap-6 px-6 py-4">
      <RouterLink :to="AppRoute.Home" class="flex items-center gap-2">
        <!-- Decorative: the app name sits right next to it. -->
        <img alt="" class="h-9 w-9" src="@/shared/assets/logo.svg" width="36" height="36" />
        <span class="text-base font-bold text-slate-900">{{ t('common.appName') }}</span>
      </RouterLink>

      <nav class="flex gap-1" :aria-label="t('nav.label')">
        <RouterLink :to="AppRoute.Home" :class="navLinkClass" :exact-active-class="navActiveClass">
          {{ t('nav.home') }}
        </RouterLink>
        <RouterLink :to="AppRoute.About" :class="navLinkClass" :exact-active-class="navActiveClass">
          {{ t('nav.about') }}
        </RouterLink>
      </nav>

      <Select
        class="ml-auto"
        :aria-label="t('common.language')"
        :model-value="locale"
        :options="localeOptions"
        @update:model-value="(v) => setLocale(v as Locale)"
      />
    </div>
  </header>
</template>
