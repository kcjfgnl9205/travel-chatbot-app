import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { FlightBatchRoute } from '@/entities/v2-flight'

import BatchHealthCard from './BatchHealthCard.vue'

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()

const route = (over: Partial<FlightBatchRoute>): FlightBatchRoute => ({
  id: 1,
  originCity: 'SEL',
  destCity: 'OSA',
  monthsAhead: 3,
  priority: 0,
  isActive: true,
  lastRunAt: hoursAgo(2),
  lastStatus: 'SUCCESS',
  ...over,
})

const routes = ref<FlightBatchRoute[]>([])

vi.mock('@/entities/v2-flight/api/useFlightQueries', () => ({
  flightQueryKey: ['v2-flight'],
  batchRoutesQueryKey: ['v2-flight', 'batch-routes'],
  monthPricesQueryKey: (query: unknown) => ['v2-flight', 'month-prices', query],
  useBatchRoutesQuery: () => ({
    data: routes,
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
  useMonthPricesQuery: () => ({
    data: ref({ items: [], total: 0 }),
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
}))

// 도시 이름은 도시 표에서 찾는다 — 서울만 등록돼 있고 OSA 는 없다고 둔다.
vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', () => ({
  useV2ResourceOptionsQuery: () => ({ data: ref([{ value: 'SEL', label: '서울' }]) }),
}))

describe('BatchHealthCard', () => {
  it('모두 하루 안에 돌았으면 문제 목록 대신 한 줄로 끝낸다', () => {
    routes.value = [route({ id: 1 }), route({ id: 2, lastRunAt: hoursAgo(20) })]
    const wrapper = mount(BatchHealthCard, { global: { stubs: { RouterLink: true } } })
    expect(wrapper.text()).toContain('켜진 노선이 모두 하루 안에 돌았습니다')
    expect(wrapper.find('tbody').exists()).toBe(false)
  })

  // 켜 두고 안 도는 노선이 수집이 멈췄다는 유일한 신호다.
  it('멈춘 노선은 표로 보여 준다', () => {
    routes.value = [route({ id: 1 }), route({ id: 2, lastRunAt: null, priority: 9 })]
    const wrapper = mount(BatchHealthCard, { global: { stubs: { RouterLink: true } } })
    expect(wrapper.text()).toContain('켜져 있는데 안 도는 노선 1개')
    expect(wrapper.find('tbody').text()).toContain('한 번도 안 돎')
  })

  it('도시는 "이름 (코드)" 로, 도시 표에 없는 코드는 코드만 보여 준다', () => {
    routes.value = [route({ id: 2, lastRunAt: null })]
    const wrapper = mount(BatchHealthCard, { global: { stubs: { RouterLink: true } } })
    const cells = wrapper.findAll('tbody td').map((cell) => cell.text())
    expect(cells[0]).toBe('서울 (SEL)')
    expect(cells[1]).toBe('OSA')
  })

  it('꺼 둔 노선은 멈춘 것으로 세지 않는다', () => {
    routes.value = [route({ id: 1, isActive: false, lastRunAt: null })]
    const wrapper = mount(BatchHealthCard, { global: { stubs: { RouterLink: true } } })
    expect(wrapper.text()).toContain('1개는 꺼져')
    expect(wrapper.text()).toContain('켜진 노선이 모두 하루 안에 돌았습니다')
  })
})
