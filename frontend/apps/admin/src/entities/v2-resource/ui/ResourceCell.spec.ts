import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ResourceCell from './ResourceCell.vue'

import type { ResourceColumn } from '../model/types'

const region: ResourceColumn = { key: 'regionId', label: '지역', nameKey: 'regionName' }

describe('ResourceCell', () => {
  it('서버가 실어 준 이름을 id 대신 보여 준다', () => {
    const wrapper = mount(ResourceCell, {
      props: { column: region, row: { regionId: 7, regionName: '오사카' } },
    })
    expect(wrapper.text()).toBe('오사카')
  })

  it('withValue 면 이름 뒤에 값을 괄호로 붙인다', () => {
    const wrapper = mount(ResourceCell, {
      props: { column: { ...region, withValue: true }, row: { regionId: 7, regionName: '오사카' } },
    })
    expect(wrapper.text()).toBe('오사카 (7)')
  })

  it('이름이 없으면 id 를 그대로, 비었으면 가로줄을 보여 준다', () => {
    const cell = (row: Record<string, unknown>) =>
      mount(ResourceCell, { props: { column: region, row } }).text()
    expect(cell({ regionId: 99, regionName: null })).toBe('99')
    expect(cell({ regionId: null, regionName: null })).toBe('—')
  })
})
