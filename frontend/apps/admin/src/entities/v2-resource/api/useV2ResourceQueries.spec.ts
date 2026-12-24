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

/** 도시 250 개 — 100 개씩 3 장. */
const CITIES = Array.from({ length: 250 }, (_, i) => ({
  code: `C${i}`,
  name: `도시${i}`,
  countryCode: i < 200 ? 'JP' : 'KR',
}))

function respond(_path: string, init: { params: { query: Record<string, string> } }) {
  const page = Number(init.params.query.page)
  const items = CITIES.slice((page - 1) * 100, page * 100)
  return Promise.resolve({
    data: {
      items,
      pagination: { page, pageSize: 100, total: 250, totalPages: 3, hasNext: page < 3 },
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

  it('표를 끝까지 받는다 — 장 수만큼만 부른다', async () => {
    const [city] = mountWith([CITY])
    await flushPromises()
    expect(GET).toHaveBeenCalledTimes(3)
    expect(city!.data.value).toHaveLength(250)
  })

  it('같은 표에서 모양만 다른 선택지는 한 번만 받는다', async () => {
    const [country, city, cityAgain] = mountWith([COUNTRY, CITY, CITY])
    await flushPromises()
    expect(GET).toHaveBeenCalledTimes(3)
    expect(country!.data.value?.map((o) => o.value)).toEqual(['JP', 'KR'])
    expect(city!.data.value).toHaveLength(250)
    expect(cityAgain!.data.value).toHaveLength(250)
  })
})
