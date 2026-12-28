import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

import V2ResourcePage from './V2ResourcePage.vue'

const route = reactive({ query: {} as Record<string, string> })

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

// 배럴이 아니라 쿼리 모듈을 가로챈다 — 배럴로 들어오든(화면) 상대 경로로 들어오든
// (`ResourceFormField`) 같은 모듈이라 한 번만 막으면 된다.
vi.mock('@/entities/v2-resource/api/useV2ResourceQueries', () => ({
  v2ResourceQueryKey: (key: string) => ['v2-resource', key],
  v2ResourceListQueryKey: (key: string, query: unknown) => ['v2-resource', key, 'list', query],
  useV2ResourceOptionsQuery: () => ({ data: ref([]), isPending: ref(false), error: ref(null) }),
  useV2ResourceListQuery: () => {
    return {
      data: ref({
        items: [
          {
            id: 7,
            name: '강릉',
            level: 'CITY',
            countryCode: 'KR',
            parentId: null,
            aliases: ['강능'],
            createdAt: '2026-12-23T01:00:00Z',
          },
        ],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1, hasNext: false },
      }),
      isPending: ref(false),
      error: ref(null),
      refetch: vi.fn(),
    }
  },
}))

// 등록·수정·삭제는 자기 스펙이 있다. 여기서는 쿼리 클라이언트 없이 마운트되게만 한다.
const open = vi.fn()
vi.mock('@/features/v2-resource-edit', () => ({
  ResourceFormModal: { name: 'ResourceFormModal', render: () => null },
  useV2ResourceMutations: () => ({ remove: { isPending: ref(false), mutateAsync: vi.fn() } }),
}))
vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ open, confirm: vi.fn() }),
}))

describe('V2ResourcePage', () => {
  beforeEach(() => {
    route.query = {}
    open.mockReset()
  })

  const mountPage = (resourceKey: 'regions' | 'outbound-links' = 'regions') =>
    mount(V2ResourcePage, { props: { resourceKey } })

  it('설정의 칸을 그대로 표 머리로 쓴다', () => {
    const headers = mountPage()
      .findAll('thead th')
      .map((th) => th.text())
    expect(headers).toEqual(['id', '이름', '단계', '나라', '상위 id', '별칭', '등록', '관리'])
  })

  it('코드 대신 읽을 수 있는 이름을 보여 준다', () => {
    expect(mountPage().find('tbody').text()).toContain('도시')
  })

  it('값이 없는 칸은 가로줄이다', () => {
    const cells = mountPage().findAll('tbody td')
    expect(cells[4]!.text()).toBe('—')
  })

  it('"등록"을 누르면 빈 폼이 열린다', async () => {
    const wrapper = mountPage()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '등록')!
      .trigger('click')
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      { config: expect.anything(), row: null },
      { once: false },
    )
  })

  it('"고치기"는 그 줄을 들고 폼을 연다', async () => {
    const wrapper = mountPage()
    await wrapper
      .findAll('tbody button')
      .find((b) => b.text() === '고치기')!
      .trigger('click')
    expect(open.mock.calls[0]![1]).toMatchObject({ row: { name: '강릉' } })
  })

  it('지역에서만 "태그"로 그 지역의 태그 창을 연다', async () => {
    await mountPage()
      .findAll('tbody button')
      .find((b) => b.text() === '태그')!
      .trigger('click')
    expect(open.mock.calls[0]![1]).toEqual({ regionId: 7, regionName: '강릉' })
    expect(mountPage('outbound-links').text()).not.toContain('태그')
  })

  // 봇이 남긴 기록은 보기만 된다 — 단추를 그리면 서버가 405 로 막는다.
  it('보기만 되는 표에는 "관리" 칸도 "등록" 단추도 없다', () => {
    const wrapper = mountPage('outbound-links')
    const headers = wrapper.findAll('thead th').map((th) => th.text())
    expect(headers).not.toContain('관리')
    expect(wrapper.findAll('button').some((b) => b.text() === '등록')).toBe(false)
  })
})
