import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { useV2ResourceOptionsQuery } from './useV2ResourceQueries'

import type { ResourceOptionsSource } from '../model/types'

const GET = vi.fn()
vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiClient: { GET: (...args: unknown[]) => GET(...args) },
}))

/** 행 250 개. 한 장 크기는 요청한 `pageSize` 를 따른다. */
const CITIES = Array.from({ length: 250 }, (_, i) => ({
  code: `C${i}`,
  name: `도시${i}`,
  countryCode: i < 200 ? 'JP' : 'KR',
}))

function respond(_path: string, init: { params: { query: Record<string, string> } }) {
  const page = Number(init.params.query.page)
  const pageSize = Number(init.params.query.pageSize)
  const totalPages = Math.ceil(CITIES.length / pageSize)
  const items = CITIES.slice((page - 1) * pageSize, page * pageSize)
  return Promise.resolve({
    data: {
      items,
      pagination: { page, pageSize, total: CITIES.length, totalPages, hasNext: page < totalPages },
    },
    response: { status: 200 },
  })
}

const COUNTRY: ResourceOptionsSource = {
  resource: 'flight-cities',
  value: 'countryCode',
  label: 'countryCode',
}
const CITY: ResourceOptionsSource = { resource: 'flight-cities', value: 'code', label: 'name' }
/** 상한을 열지 않은 표 — 한 장에 100 줄. */
const CATEGORY: ResourceOptionsSource = { resource: 'categories', value: 'code', label: 'name' }

const pageSizes = () =>
  GET.mock.calls.map(
    ([, init]) => (init as { params: { query: { pageSize: string } } }).params.query.pageSize,
  )

/** 같은 화면에 선택지 칸 여러 개가 떠 있는 상황. */
function mountWith(sources: ResourceOptionsSource[]) {
  const results: ReturnType<typeof useV2ResourceOptionsQuery>[] = []
  const Host = defineComponent({
    setup() {
      for (const source of sources) results.push(useV2ResourceOptionsQuery(source))
      return () => h('div')
    },
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient }]] } })
  return results
}

describe('useV2ResourceOptionsQuery', () => {
  beforeEach(() => {
    GET.mockReset()
    GET.mockImplementation(respond)
  })

  it('상한을 연 표(도시)는 1000 줄씩이라 한 번에 받는다', async () => {
    const [city] = mountWith([CITY])
    await flushPromises()
    expect(pageSizes()).toEqual(['1000'])
    expect(city!.data.value).toHaveLength(250)
  })

  it('나머지 표는 100 줄씩 끝까지 받는다 — 장 수만큼만 부른다', async () => {
    const [category] = mountWith([CATEGORY])
    await flushPromises()
    expect(pageSizes()).toEqual(['100', '100', '100'])
    expect(category!.data.value).toHaveLength(250)
  })

  it('같은 표에서 모양만 다른 선택지는 한 번만 받는다', async () => {
    const [country, city, cityAgain] = mountWith([COUNTRY, CITY, CITY])
    await flushPromises()
    expect(GET).toHaveBeenCalledTimes(1)
    expect(country!.data.value?.map((o) => o.value)).toEqual(['JP', 'KR'])
    expect(city!.data.value).toHaveLength(250)
    expect(cityAgain!.data.value).toHaveLength(250)
  })
})
