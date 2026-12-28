import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { Place } from '@/entities/v2-place'

import PlaceImageEditor from './PlaceImageEditor.vue'

const upload = vi.fn()
vi.mock('../api/usePlaceImageMutations', () => ({
  FINDABLE_CATEGORIES: ['ATTRACTION', 'BEACH'],
  usePlaceImageMutations: () => ({
    upload: { isPending: ref(false), mutateAsync: upload },
    find: { isPending: ref(false), mutateAsync: vi.fn() },
    clear: { isPending: ref(false), mutateAsync: vi.fn() },
  }),
}))

const render = (over: Partial<Place>) =>
  mount(PlaceImageEditor, {
    props: {
      place: {
        id: 1,
        name: '오죽헌',
        category: 'ATTRACTION',
        imageUrl: null,
        imageSource: null,
        ...over,
      } as Place,
    },
  })

async function pick(wrapper: ReturnType<typeof render>, file: File) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
}

describe('PlaceImageEditor', () => {
  beforeEach(() => upload.mockReset())

  it('위키미디어 찾기는 사진이 빈 관광지·바다에만 보인다', () => {
    expect(render({}).text()).toContain('위키미디어에서 찾기')
    expect(render({ category: 'CAFE' }).text()).not.toContain('위키미디어에서 찾기')
    expect(render({ imageUrl: 'https://a/b.jpg' }).text()).not.toContain('위키미디어에서 찾기')
  })

  it('고른 사진을 바로 올린다', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await pick(render({}), file)
    expect(upload).toHaveBeenCalledWith({ id: 1, file })
  })

  it('못 쓰는 파일은 보내지 않고 이유를 보여 준다', async () => {
    const wrapper = render({})
    await pick(wrapper, new File(['x'], 'a.gif', { type: 'image/gif' }))
    expect(upload).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').text()).toContain('JPEG')
  })
})
