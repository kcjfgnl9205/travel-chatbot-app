import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, toValue } from 'vue'

import PlaceChildrenCard from './PlaceChildrenCard.vue'

const asked = vi.fn()
vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', () => ({
  useV2ResourceOptionsQuery: () => ({ data: ref([]) }),
  useV2ResourceListQuery: (_config: unknown, query: unknown) => {
    asked(toValue(query as () => unknown))
    return {
      data: ref({ items: [{ id: 9, placeId: 101, name: '디럭스', maxGuests: 2 }] }),
      isPending: ref(false),
      error: ref(null),
      refetch: vi.fn(),
    }
  },
}))

const remove = vi.fn()
vi.mock('@/features/v2-resource-edit', () => ({
  ResourceFormModal: { name: 'ResourceFormModal', render: () => null },
  useV2ResourceMutations: () => ({ remove: { isPending: ref(false), mutateAsync: remove } }),
}))
const open = vi.fn()
vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ open, confirm: () => Promise.resolve(true) }),
}))

const render = (blocked = '') =>
  mount(PlaceChildrenCard, { props: { placeId: 101, resourceKey: 'room-types', blocked } })
const button = (wrapper: ReturnType<typeof render>, text: string) =>
  wrapper.findAll('button').find((item) => item.text() === text)!

describe('PlaceChildrenCard', () => {
  beforeEach(() => {
    open.mockReset()
    remove.mockReset()
  })

  it('이 장소 것만 부르고, 등록할 때 장소 id 를 채워 준다', async () => {
    const wrapper = render()
    expect(asked).toHaveBeenCalledWith(expect.objectContaining({ placeId: '101' }))
    await button(wrapper, '등록').trigger('click')
    expect(open.mock.calls[0]![1]).toMatchObject({ row: null, preset: { placeId: '101' } })
  })

  it('지우기는 그 줄을 지운다', async () => {
    await button(render(), '지우기').trigger('click')
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('9'))
  })

  it('막힌 이유가 있으면 등록할 수 없다', () => {
    const wrapper = render('숙소 상세를 먼저 채우세요.')
    expect(button(wrapper, '등록').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('숙소 상세를 먼저')
  })
})
