import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, ref, toValue } from 'vue'

import type { ResourceOptionsSource } from '@/entities/v2-resource'

import PlaceFilters from './PlaceFilters.vue'

// 지역 칸이 어떤 조건으로 선택지를 부르는지 그대로 이름에 실어 돌려준다.
vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', () => ({
  useV2ResourceOptionsQuery: (source: () => ResourceOptionsSource | null) => ({
    data: computed(() => {
      const from = toValue(source)
      return from ? [{ value: 'x', label: JSON.stringify(from.query ?? {}) }] : undefined
    }),
    isPending: ref(false),
    error: ref(null),
  }),
}))

const render = (modelValue: Record<string, string> = {}) =>
  mount(PlaceFilters, { props: { modelValue } })

describe('PlaceFilters', () => {
  it('첫 줄은 이름·나라·지역, 둘째 줄은 종류·검수·추천·썸네일', () => {
    const rows = render()
      .findAll('.grid')
      .map((row) => row.findAll('label').map((label) => label.text()))
    expect(rows).toEqual([
      ['이름 찾기', '나라', '지역'],
      ['종류', '검수', '추천에 쓰나', '썸네일이 있나'],
    ])
  })

  it('나라를 고르면 지역 선택지를 그 나라로 좁힌다', async () => {
    const region = render({ countryCode: 'JP' }).findAll('select')[1]!
    await region.trigger('focus')
    expect(region.text()).toContain('{"countryCode":"JP"}')
  })

  it('나라를 바꾸면 골라 둔 지역을 비운다', async () => {
    const wrapper = render({ q: '파도', regionId: '3' })
    const country = wrapper.findAll('select')[0]!
    await country.trigger('focus')
    await country.setValue('x')
    expect(wrapper.emitted('update:modelValue')).toEqual([
      [{ q: '파도', countryCode: 'x', regionId: '' }],
    ])
  })
})
