import { afterEach, describe, expect, it } from 'vitest'

import { useToast } from './useToast'

afterEach(() => {
  // 큐는 모듈 싱글턴이라 테스트끼리 샌다 — 매번 비운다.
  useToast().clear()
})

describe('useToast', () => {
  it('빈 큐로 시작한다', () => {
    expect(useToast().items.value).toEqual([])
  })

  it('변형별로 쌓이고 순서를 지킨다', () => {
    const toast = useToast()
    toast.success('저장했습니다')
    toast.error('실패했습니다')

    expect(toast.items.value.map((item) => [item.variant, item.title])).toEqual([
      ['success', '저장했습니다'],
      ['error', '실패했습니다'],
    ])
  })

  it('어디서 호출하든 같은 큐를 본다', () => {
    useToast().info('하나')
    // API 인터셉터처럼 다른 모듈에서 부른 상황
    expect(useToast().items.value).toHaveLength(1)
  })

  it('설명과 지속시간을 받는다', () => {
    const toast = useToast()
    toast.warning('세션이 곧 만료됩니다', { description: '5분 남았습니다', duration: 0 })

    const [item] = toast.items.value
    expect(item?.description).toBe('5분 남았습니다')
    expect(item?.duration).toBe(0)
  })

  it('에러는 성공보다 오래 떠 있다', () => {
    const toast = useToast()
    toast.success('됐습니다')
    toast.error('안 됐습니다')

    const [success, error] = toast.items.value
    expect(error!.duration).toBeGreaterThan(success!.duration!)
  })

  it('id 로 하나만 지운다', () => {
    const toast = useToast()
    const first = toast.success('하나')
    toast.success('둘')

    toast.dismiss(first)

    expect(toast.items.value.map((item) => item.title)).toEqual(['둘'])
  })

  it('없는 id 를 지워도 조용히 넘어간다', () => {
    const toast = useToast()
    toast.success('하나')
    toast.dismiss(-1)
    expect(toast.items.value).toHaveLength(1)
  })

  it('id 는 겹치지 않는다', () => {
    const toast = useToast()
    const ids = [toast.success('a'), toast.success('b'), toast.success('c')]
    expect(new Set(ids).size).toBe(3)
  })

  it('clear 로 전부 치운다', () => {
    const toast = useToast()
    toast.success('하나')
    toast.error('둘')

    toast.clear()

    expect(toast.items.value).toEqual([])
  })
})
