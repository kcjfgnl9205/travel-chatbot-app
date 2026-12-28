import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { V2_RESOURCES } from '@/entities/v2-resource'

import ResourceFilters from './ResourceFilters.vue'

vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useV2ResourceOptionsQuery: () => ({ data: ref([]), isPending: ref(false), error: ref(null) }),
}))

const cities = V2_RESOURCES['flight-cities']

function mountFilters(modelValue: Record<string, string> = {}) {
  return mount(ResourceFilters, { props: { config: cities, modelValue } })
}

describe('ResourceFilters', () => {
  it('항공권 도시는 검색창 하나와 정렬 버튼만 둔다', () => {
    const wrapper = mountFilters()

    expect(wrapper.findAll('input')).toHaveLength(1)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.get('[role="tablist"]').attributes('aria-label')).toBe('정렬')
    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual(['코드순', '이름순'])
  })

  it('월별 예상가는 출발 / 도착 / 월 세 줄이고 출처 필터는 없다', () => {
    const wrapper = mount(ResourceFilters, {
      props: { config: V2_RESOURCES['flight-month-prices'], modelValue: {} },
    })
    const rows = wrapper.findAll('.grid').map((row) => row.findAll('label').map((l) => l.text()))

    expect(rows).toEqual([['출발 나라', '출발 도시'], ['도착 나라', '도착 도시'], ['월']])
    expect(wrapper.get('input').attributes('type')).toBe('month')
  })

  it('정렬을 안 보냈으면 서버 기본(첫 항목)을 고른 것으로 보여 준다', () => {
    const wrapper = mountFilters()

    expect(wrapper.findAll('[role="tab"]')[0]?.attributes('aria-selected')).toBe('true')
  })

  it('정렬 버튼을 누르면 다른 조건은 두고 sort 만 바꿔 올린다', async () => {
    const wrapper = mountFilters({ q: '오사' })

    await wrapper.findAll('[role="tab"]')[1]?.trigger('mousedown', { button: 0 })

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([{ q: '오사', sort: 'name' }])
  })
})
