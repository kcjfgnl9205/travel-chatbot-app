import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { AppRoute, AppRouteName } from '@/shared/config/routes'
import { i18n, setLocale } from '@/shared/i18n'

import SiteFooter from './SiteFooter.vue'

const stub = { template: '<div />' }

async function mountFooter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: AppRoute.Home, name: AppRouteName.Home, component: stub },
      { path: AppRoute.About, name: AppRouteName.About, component: stub },
    ],
  })
  await router.push(AppRoute.Home)
  await router.isReady()
  return mount(SiteFooter, { global: { plugins: [i18n, router] } })
}

describe('SiteFooter', () => {
  beforeEach(() => {
    setLocale('ko')
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('shows the current year and the app name', async () => {
    const wrapper = await mountFooter()
    expect(wrapper.text()).toContain(String(new Date().getFullYear()))
    expect(wrapper.text()).toContain(i18n.global.t('common.appName'))
  })

  it('links to the about page', async () => {
    const wrapper = await mountFooter()
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toContain(AppRoute.About)
  })
})
