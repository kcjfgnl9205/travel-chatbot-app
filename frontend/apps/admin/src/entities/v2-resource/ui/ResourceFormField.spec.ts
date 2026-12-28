import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref, toValue, type MaybeRefOrGetter } from 'vue'

import ResourceFormField from './ResourceFormField.vue'

import type { ResourceField, ResourceOptionsSource } from '../model/types'

// 선택지를 부르는지는 훅에 넘긴 출처가 null 인지로 본다(null 이면 부르지 않는다).
let source: MaybeRefOrGetter<ResourceOptionsSource | null> = null
vi.mock('../api/useV2ResourceQueries', () => ({
  useV2ResourceOptionsQuery: (s: MaybeRefOrGetter<ResourceOptionsSource | null>) => {
    source = s
    return { data: ref([{ value: '3', label: '강릉' }]) }
  },
}))

const REGION: ResourceOptionsSource = { resource: 'regions', value: 'id', label: 'name' }
const field: ResourceField = {
  key: 'parentId',
  label: '상위 지역',
  type: 'number',
  optionsFrom: REGION,
}

describe('ResourceFormField 다른 표 선택지', () => {
  it('화면에 들어온 것만으로는 부르지 않는다', () => {
    mount(ResourceFormField, { props: { field, modelValue: '' } })
    expect(toValue(source)).toBeNull()
  })

  it.each(['pointerenter', 'focus'])('%s 하면 그때 부른다', async (event) => {
    const wrapper = mount(ResourceFormField, { props: { field, modelValue: '' } })
    await wrapper.find('select').trigger(event)
    expect(toValue(source)).toEqual(REGION)
  })

  it('이미 값이 있으면 이름을 보여야 하므로 바로 부른다', () => {
    const wrapper = mount(ResourceFormField, { props: { field, modelValue: '3' } })
    expect(toValue(source)).toEqual(REGION)
    const select = wrapper.find('select').element as HTMLSelectElement
    expect(select.value).toBe('3')
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('강릉')
  })
})
