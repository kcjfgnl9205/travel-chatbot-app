import { describe, expect, it } from 'vitest'

import { resolveFilterField, setFilterValue, toServerFilters } from './filters'

import type { ResourceField } from '../model/types'

const country: ResourceField = {
  key: 'originCountry',
  label: '출발 나라',
  type: 'text',
  localOnly: true,
}
const city: ResourceField = {
  key: 'originCity',
  label: '출발 도시',
  type: 'text',
  optionsFrom: {
    resource: 'flight-cities',
    value: 'code',
    label: 'name',
    queryFrom: { countryCode: 'originCountry' },
  },
}
const fields = [country, city]

describe('resolveFilterField', () => {
  it('나라를 고르면 도시 선택지를 그 나라로 좁힌다', () => {
    expect(resolveFilterField(city, { originCountry: 'JP' }).optionsFrom?.query).toEqual({
      countryCode: 'JP',
    })
  })

  it('나라가 비면 조건 없이 다 부른다', () => {
    expect(resolveFilterField(city, {}).optionsFrom?.query).toEqual({})
  })

  it('기대는 칸이 없는 필터는 그대로 둔다', () => {
    expect(resolveFilterField(country, { originCountry: 'JP' })).toBe(country)
  })
})

describe('setFilterValue', () => {
  it('나라를 바꾸면 그 나라에 기대던 도시를 비운다', () => {
    const next = setFilterValue(
      fields,
      { originCountry: 'KR', originCity: 'SEL' },
      {
        key: 'originCountry',
        value: 'JP',
      },
    )
    expect(next).toEqual({ originCountry: 'JP', originCity: '' })
  })

  it('도시를 바꿔도 나라는 그대로다', () => {
    const next = setFilterValue(
      fields,
      { originCountry: 'JP' },
      { key: 'originCity', value: 'OSA' },
    )
    expect(next).toEqual({ originCountry: 'JP', originCity: 'OSA' })
  })
})

describe('toServerFilters', () => {
  it('화면에서만 쓰는 나라와 빈 칸은 서버로 보내지 않는다', () => {
    expect(toServerFilters(fields, { originCountry: 'JP', originCity: 'OSA', q: '' })).toEqual({
      originCity: 'OSA',
    })
  })
})
