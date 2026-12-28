import { describe, expect, it } from 'vitest'

import {
  V2_RESOURCES,
  V2_RESOURCE_GROUPS,
  V2_RESOURCE_ORDER,
  V2_RESOURCE_ROUTES,
  resourcesOfGroup,
} from './resources'

import type { V2ResourceKey } from './types'

const keys = Object.keys(V2_RESOURCES) as V2ResourceKey[]
const configs = keys.map((key) => V2_RESOURCES[key])

/**
 * 설정이 열아홉 벌이라 하나를 더하다 빠뜨리기 쉽다 — 사이드바에 안 뜨거나, 라우트가
 * 없거나, 경로가 다른 표를 가리키는 일을 여기서 잡는다.
 */
describe('v2 리소스 설정', () => {
  it('모든 표가 차례와 라우트에 들어 있다', () => {
    expect([...V2_RESOURCE_ORDER].sort()).toEqual([...keys].sort())
    for (const key of keys) expect(V2_RESOURCE_ROUTES[key]).toBeTruthy()
  })

  it('설정의 key 와 레지스트리의 키가 같다', () => {
    for (const key of keys) expect(V2_RESOURCES[key].key).toBe(key)
  })

  it('경로가 자기 표를 가리킨다', () => {
    for (const config of configs) {
      expect(config.path).toBe(`/api/v2/admin/${config.key}`)
      if (config.itemPath) expect(config.itemPath).toBe(`${config.path}/{id}`)
    }
  })

  it('보기만 되는 표에는 폼 칸이 없다 — 단추를 그릴 일도 없다', () => {
    for (const config of configs) {
      if (config.ops !== 'full') expect(config.fields).toEqual([])
    }
  })

  it('고치거나 지울 수 있으면 줄을 가리킬 칸이 있다', () => {
    for (const config of configs) {
      if (config.ops !== 'read') expect(config.idKey).toBeTruthy()
    }
  })

  it('표 칸과 폼 칸에 같은 key 가 두 번 나오지 않는다', () => {
    for (const config of configs) {
      const columns = config.columns.map((c) => c.key)
      expect(new Set(columns).size).toBe(columns.length)
      const fields = config.fields.map((f) => f.key)
      expect(new Set(fields).size).toBe(fields.length)
    }
  })

  it('"관리" 칸과 부딪히는 이름을 쓰지 않는다 — 화면이 그 자리에 단추를 넣는다', () => {
    for (const config of configs) {
      expect(config.columns.some((column) => column.key === 'actions')).toBe(false)
    }
  })

  it('모든 표가 사이드바 묶음 하나에 들어간다', () => {
    const grouped = V2_RESOURCE_GROUPS.flatMap((group) => resourcesOfGroup(group))
    expect(grouped).toHaveLength(configs.length)
  })

  it('다른 표에서 고르는 칸은 그 표가 실제로 있는 칸을 가리킨다', () => {
    for (const config of configs) {
      for (const field of [...config.fields, ...config.filters]) {
        if (!field.optionsFrom) continue
        const source = V2_RESOURCES[field.optionsFrom.resource]
        expect(source).toBeTruthy()
        const columns = source.columns.map((column) => column.key)
        expect(columns).toContain(field.optionsFrom.value)
        expect(columns).toContain(field.optionsFrom.label)
      }
    }
  })

  // 셀렉트에 CITY·RUNNING 같은 코드가 그대로 나오지 않게 한다.
  it('고정 선택지는 모두 한글 이름이 있다', () => {
    for (const config of Object.values(V2_RESOURCES)) {
      const fields = [...config.filters, ...('fields' in config ? config.fields : [])]
      for (const field of fields) {
        for (const option of field.options ?? []) {
          expect(field.optionLabels?.[option], `${config.key}.${field.key}.${option}`).toBeTruthy()
        }
      }
    }
  })
})
