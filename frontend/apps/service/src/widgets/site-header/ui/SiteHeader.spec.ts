import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { AppRoute, AppRouteName } from '@/shared/config/routes'
import { i18n, setLocale } from '@/shared/i18n'

import SiteHeader from './SiteHeader.vue'

const stub = { template: '<div />' }

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: AppRoute.Home, name: AppRouteName.Home, component: stub },
      { path: AppRoute.About, name: AppRouteName.About, component: stub },
    ],
  })
}

async function mountHeader() {
  const router = createTestRouter()
  await router.push(AppRoute.Home)
  await router.isReady()
  return mount(SiteHeader, { global: { plugins: [i18n, router] } })
}

describe('SiteHeader', () => {
  beforeEach(() => {
    setLocale('ko')
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('links to every top-level page', async () => {
    const wrapper = await mountHeader()
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))

    expect(hrefs).toContain(AppRoute.Home)
    expect(hrefs).toContain(AppRoute.About)
  })

  it('labels the navigation in the active locale', async () => {
    const wrapper = await mountHeader()
    expect(wrapper.text()).toContain('홈')
    expect(wrapper.text()).toContain('소개')
  })

  it('follows a locale change', async () => {
    const wrapper = await mountHeader()

    setLocale('en')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Home')
    expect(wrapper.text()).toContain('About')
  })
})
