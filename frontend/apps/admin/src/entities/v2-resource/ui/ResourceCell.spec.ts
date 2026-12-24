import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import ResourceCell from './ResourceCell.vue'

import type { ResourceColumn } from '../model/types'

vi.mock('../api/useV2ResourceQueries', () => ({
  useV2ResourceOptionsQuery: () => ({ data: ref([{ value: '7', label: '오사카' }]) }),
}))

const region: ResourceColumn = {
  key: 'regionId',
  label: '지역',
  labelsFrom: { resource: 'regions', value: 'id', label: 'name' },
}

describe('ResourceCell', () => {
  it('다른 표에서 찾은 이름을 id 대신 보여 준다', () => {
    const wrapper = mount(ResourceCell, { props: { column: region, row: { regionId: 7 } } })
    expect(wrapper.text()).toBe('오사카')
  })

  it('withValue 면 이름 뒤에 값을 괄호로 붙인다', () => {
    const wrapper = mount(ResourceCell, {
      props: { column: { ...region, withValue: true }, row: { regionId: 7 } },
    })
    expect(wrapper.text()).toBe('오사카 (7)')
  })

  it('이름을 못 찾으면 id 를 그대로, 비었으면 가로줄을 보여 준다', () => {
    expect(mount(ResourceCell, { props: { column: region, row: { regionId: 99 } } }).text()).toBe(
      '99',
    )
    expect(mount(ResourceCell, { props: { column: region, row: { regionId: null } } }).text()).toBe(
      '—',
    )
  })
})
