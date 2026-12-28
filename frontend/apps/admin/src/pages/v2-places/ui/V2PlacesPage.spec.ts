import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

import V2PlacesPage from './V2PlacesPage.vue'

const route = reactive({ query: {} as Record<string, string> })
const push = vi.fn()

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push, replace: vi.fn() }),
}))

const place = {
  id: 101,
  regionId: 3,
  regionName: '강릉',
  category: 'STAY',
  categoryName: '숙소',
  name: '파도호텔',
  nameLocal: null,
  nameEn: null,
  imageUrl: 'https://img.test/a.jpg',
  imageSource: null,
  description: null,
  address: '강릉시 해안로 1',
  lat: 37.79,
  lng: 128.91,
  priceLevel: 3,
  stayMinutes: null,
  indoor: true,
  popularity: 0.5,
  details: null,
  source: 'kakao',
  sourceId: '7913306',
  isActive: true,
  verifyStatus: 'AUTO',
  verifiedAt: null,
  createdAt: '2026-12-23T01:00:00Z',
  updatedAt: '2026-12-23T01:00:00Z',
}

vi.mock('@/entities/v2-place/api/usePlaceQueries', () => ({
  placeQueryKey: ['v2-place'],
  placesQueryKey: (query: unknown) => ['v2-place', 'list', query],
  placeDetailQueryKey: (id: number) => ['v2-place', 'detail', id],
  usePlaceQuery: () => ({ data: ref(null), isPending: ref(false), error: ref(null) }),
  usePlacesQuery: () => ({
    data: ref({
      items: [place],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1, hasNext: false },
    }),
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
}))

// 조건 줄의 지역·종류 선택지는 메타데이터에서 온다 — 쿼리 클라이언트 없이 마운트되게 막는다.
vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', () => ({
  v2ResourceQueryKey: (key: string) => ['v2-resource', key],
  v2ResourceListQueryKey: (key: string, query: unknown) => ['v2-resource', key, 'list', query],
  useV2ResourceOptionsQuery: () => ({ data: ref([]), isPending: ref(false), error: ref(null) }),
  useV2ResourceListQuery: () => ({
    data: ref({ items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
}))

const fill = vi.fn()
const runImages = vi.fn()
vi.mock('@/features/v2-place-edit', () => ({
  useFillPlaceImages: () => ({
    running: ref(false),
    filled: ref(2),
    missing: ref(1),
    run: runImages,
    stop: vi.fn(),
  }),
  FILL_LIMIT: '20',
  PlaceFormModal: { name: 'PlaceFormModal', render: () => null },
  useEmbeddingMutations: () => ({
    fillEmbeddings: { isPending: ref(false), mutateAsync: fill },
  }),
}))

const open = vi.fn()
vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ open, confirm: vi.fn() }),
}))

describe('V2PlacesPage', () => {
  beforeEach(() => {
    route.query = {}
    push.mockReset()
    open.mockReset()
    fill.mockReset()
  })

  it('검수·추천 여부를 코드가 아니라 말로 보여 준다', () => {
    const body = mount(V2PlacesPage).find('tbody').text()
    expect(body).toContain('검수 전')
    expect(body).toContain('쓴다')
  })

  it('줄을 누르면 그 장소 상세로 간다', async () => {
    await mount(V2PlacesPage).find('tbody tr').trigger('click')
    expect(push).toHaveBeenCalledWith({ path: '/v2/places/101' })
  })

  it('지역·종류는 id·코드가 아니라 이름으로 보여 준다', () => {
    const body = mount(V2PlacesPage).find('tbody').text()
    expect(body).toContain('강릉')
    expect(body).toContain('숙소')
    expect(body).not.toContain('STAY')
  })

  it('카카오맵 링크는 새 창으로 열리고, 우리 상세로는 넘어가지 않는다', async () => {
    const link = mount(V2PlacesPage).find('tbody a')
    expect(link.attributes()).toMatchObject({
      href: 'https://place.map.kakao.com/7913306',
      target: '_blank',
    })
    await link.trigger('click')
    expect(push).not.toHaveBeenCalled()
  })

  it('"사진 채우기"는 빈 썸네일 찾기를 돌린다', async () => {
    const wrapper = mount(V2PlacesPage)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '사진 채우기')!
      .trigger('click')
    expect(runImages).toHaveBeenCalledWith(undefined)
  })

  it('"등록"은 빈 폼을 연다', async () => {
    const wrapper = mount(V2PlacesPage)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '등록')!
      .trigger('click')
    expect(open).toHaveBeenCalledWith(expect.anything(), { place: null }, { once: false })
  })
})
