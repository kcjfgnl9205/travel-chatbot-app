import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'

import RegionTagsModal from './RegionTagsModal.vue'

const data = ref<unknown>()
const mutateAsync = vi.fn()
vi.mock('../api/useRegionTags', () => ({
  useRegionTags: () => ({
    query: { data, isPending: ref(false), error: ref(null), refetch: vi.fn() },
    save: { isPending: ref(false), mutateAsync },
  }),
}))

const TagPickerModal = { name: 'TagPickerModal', props: ['tags'], template: '<div />' }
const render = () =>
  mount(RegionTagsModal, {
    props: { open: true, regionId: 3, regionName: '강릉' },
    global: { stubs: { TagPickerModal, Modal: true } },
  })

describe('RegionTagsModal', () => {
  beforeEach(() => {
    data.value = undefined
    mutateAsync.mockReset()
  })

  it('붙어 있던 태그를 받기 전에는 고르기 창을 띄우지 않는다', async () => {
    const wrapper = render()
    expect(wrapper.findComponent(TagPickerModal).exists()).toBe(false)
    data.value = [{ tagId: 1 }]
    await nextTick()
    expect(wrapper.findComponent(TagPickerModal).props('tags')).toEqual([{ tagId: 1 }])
  })

  it('저장하면 창을 닫는다', async () => {
    data.value = []
    const wrapper = render()
    const tags = [{ tagId: 1, score: 0.8, source: 'MANUAL' }]
    wrapper.findComponent(TagPickerModal).vm.$emit('save', tags)
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toEqual([[false]]))
    expect(mutateAsync).toHaveBeenCalledWith(tags)
  })
})
