import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { usePaginationQuery, type UsePaginationQueryOptions } from './usePaginationQuery'

/**
 * 컴포저블이 **주소를 실제로 고치는지** 보려면 진짜 라우터가 필요하다 — 라우터를 흉내 내면
 * 정작 확인하고 싶은 "쿼리가 URL 에 남는가"를 테스트가 스스로 보장해 버린다.
 */
async function open(path: string, options: UsePaginationQueryOptions) {
  let api!: ReturnType<typeof usePaginationQuery>

  const Host = defineComponent({
    setup() {
      api = usePaginationQuery(options)
      return () => h('div')
    },
  })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/items', component: { template: '<div />' } }],
  })
  await router.push(path)
  await router.isReady()

  mount(Host, { global: { plugins: [router] } })
  await flushPromises()
  return { api, router }
}

describe('usePaginationQuery', () => {
  it('쿼리가 없으면 1쪽이다', async () => {
    const { api } = await open('/items', { total: 95 })
    expect(api.page.value).toBe(1)
    expect(api.totalPages.value).toBe(10)
    expect(api.offset.value).toBe(0)
  })

  it('쿼리의 쪽 번호를 읽고 offset 을 센다', async () => {
    const { api } = await open('/items?page=3', { total: 95 })
    expect(api.page.value).toBe(3)
    expect(api.offset.value).toBe(20)
  })

  // 주소창은 사용자가 아무 값이나 넣을 수 있는 입력이다(`rules/80`).
  it('쓰레기 값은 1쪽으로 떨어진다', async () => {
    expect((await open('/items?page=abc', { total: 95 })).api.page.value).toBe(1)
    expect((await open('/items?page=0', { total: 95 })).api.page.value).toBe(1)
    expect((await open('/items?page=-4', { total: 95 })).api.page.value).toBe(1)
  })

  it('범위를 넘는 쪽은 마지막 쪽으로 당긴다', async () => {
    expect((await open('/items?page=999', { total: 95 })).api.page.value).toBe(10)
  })

  it('같은 키가 여러 번 오면 첫 값만 본다', async () => {
    expect((await open('/items?page=2&page=7', { total: 95 })).api.page.value).toBe(2)
  })

  it('setPage 가 주소를 고친다', async () => {
    const { api, router } = await open('/items', { total: 95 })
    api.setPage(4)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('4')
    expect(api.page.value).toBe(4)
  })

  // 다른 조건(검색어·필터)이 날아가면 페이지만 바꿨는데 목록이 통째로 달라진다.
  it('다른 쿼리는 건드리지 않는다', async () => {
    const { api, router } = await open('/items?q=hello&sort=name', { total: 95 })
    api.setPage(3)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ q: 'hello', sort: 'name', page: '3' })
  })

  it('1쪽으로 돌아가면 파라미터를 지운다', async () => {
    const { api, router } = await open('/items?page=5', { total: 95 })
    api.setPage(1)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('같은 쪽이면 기록을 남기지 않는다', async () => {
    const { api, router } = await open('/items?page=3', { total: 95 })
    const before = router.currentRoute.value.fullPath
    api.setPage(3)
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(before)
  })

  it('범위 밖으로 보내도 끝으로 가둔다', async () => {
    const { api, router } = await open('/items', { total: 95 })
    api.setPage(999)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('10')
  })

  it('키를 바꿔 한 화면에 목록 둘을 둘 수 있다', async () => {
    const { api, router } = await open('/items?userPage=2', { total: 95, pageKey: 'userPage' })
    expect(api.page.value).toBe(2)
    api.setPage(5)
    await flushPromises()
    expect(router.currentRoute.value.query.userPage).toBe('5')
  })

  it('total 이 반응형이면 전체 쪽 수도 따라 바뀐다', async () => {
    const total = ref(95)
    const { api } = await open('/items?page=9', { total })
    expect(api.page.value).toBe(9)

    // 필터가 걸려 목록이 줄면 읽는 쪽은 마지막 쪽으로 당겨진다.
    total.value = 12
    await flushPromises()
    expect(api.totalPages.value).toBe(2)
    expect(api.page.value).toBe(2)
  })

  it('defaultPageSize 를 주면 offset 과 전체 쪽 수가 함께 바뀐다', async () => {
    const { api } = await open('/items?page=3', { total: 95, defaultPageSize: 20 })
    expect(api.totalPages.value).toBe(5)
    expect(api.offset.value).toBe(40)
  })
})

describe('usePaginationQuery — 쪽당 개수(size)', () => {
  it('size 가 없으면 기본값이고 주소에도 적지 않는다', async () => {
    const { api, router } = await open('/items', { total: 95 })
    expect(api.pageSize.value).toBe(10)
    expect(router.currentRoute.value.query.size).toBeUndefined()
  })

  it('주소의 size 를 읽어 전체 쪽 수와 offset 에 반영한다', async () => {
    const { api } = await open('/items?page=2&size=20', { total: 95 })
    expect(api.pageSize.value).toBe(20)
    expect(api.totalPages.value).toBe(5)
    expect(api.offset.value).toBe(20)
  })

  // 주소를 그대로 믿고 서버에 넘기면 한 번에 전부 긁는 요청이 된다(`rules/80`).
  it('목록에 없는 size 는 기본값으로 떨어진다', async () => {
    expect((await open('/items?size=99999', { total: 95 })).api.pageSize.value).toBe(10)
    expect((await open('/items?size=abc', { total: 95 })).api.pageSize.value).toBe(10)
    expect((await open('/items?size=0', { total: 95 })).api.pageSize.value).toBe(10)
    expect((await open('/items?size=-20', { total: 95 })).api.pageSize.value).toBe(10)
  })

  it('받아들일 목록을 직접 정할 수 있다', async () => {
    const { api } = await open('/items?size=25', {
      total: 95,
      defaultPageSize: 25,
      pageSizeOptions: [25, 50],
    })
    expect(api.pageSize.value).toBe(25)
    expect(api.pageSizeOptions).toEqual([25, 50])
  })

  it('setPageSize 가 주소에 size 를 적는다', async () => {
    const { api, router } = await open('/items', { total: 95 })
    api.setPageSize(50)
    await flushPromises()
    expect(router.currentRoute.value.query.size).toBe('50')
    expect(api.pageSize.value).toBe(50)
  })

  // 쪽당 개수가 바뀌면 3쪽은 이제 다른 자리를 가리킨다 — 그대로 두면 엉뚱한 구간이 뜬다.
  it('쪽당 개수를 바꾸면 1쪽으로 되돌린다', async () => {
    const { api, router } = await open('/items?page=3', { total: 95 })
    api.setPageSize(50)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBeUndefined()
    expect(api.page.value).toBe(1)
  })

  it('기본값으로 되돌리면 size 파라미터를 지운다', async () => {
    const { api, router } = await open('/items?size=50', { total: 95 })
    api.setPageSize(10)
    await flushPromises()
    expect(router.currentRoute.value.query.size).toBeUndefined()
  })

  it('목록에 없는 값을 넣으면 기본값으로 떨어진다', async () => {
    const { api, router } = await open('/items?size=50', { total: 95 })
    api.setPageSize(37)
    await flushPromises()
    expect(api.pageSize.value).toBe(10)
    expect(router.currentRoute.value.query.size).toBeUndefined()
  })

  it('같은 개수면 기록을 남기지 않는다', async () => {
    const { api, router } = await open('/items?page=3&size=20', { total: 95 })
    const before = router.currentRoute.value.fullPath
    api.setPageSize(20)
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(before)
  })

  it('다른 쿼리는 건드리지 않는다', async () => {
    const { api, router } = await open('/items?q=hello&page=3', { total: 95 })
    api.setPageSize(20)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ q: 'hello', size: '20' })
  })

  it('키를 바꿔 한 화면에 목록 둘을 둘 수 있다', async () => {
    const { api, router } = await open('/items?userSize=20', {
      total: 95,
      sizeKey: 'userSize',
    })
    expect(api.pageSize.value).toBe(20)
    api.setPageSize(50)
    await flushPromises()
    expect(router.currentRoute.value.query.userSize).toBe('50')
  })
})
