import { describe, expect, it } from 'vitest'

import { toFormValues, toResourceBody, validateResourceForm } from './form'

import type { ResourceField } from '../model/types'

const fields: ResourceField[] = [
  { key: 'code', label: '코드', type: 'text', required: true, immutable: true },
  { key: 'name', label: '이름', type: 'text', required: true },
  { key: 'sortOrder', label: '순서', type: 'number' },
  { key: 'parentId', label: '상위', type: 'number' },
  { key: 'aliases', label: '별칭', type: 'tags' },
  { key: 'isActive', label: '쓰나', type: 'boolean' },
  { key: 'codes', label: '판매처 코드', type: 'json' },
]

describe('toFormValues', () => {
  it('배열은 쉼표로 잇고, 없는 값은 빈 칸이 된다', () => {
    const values = toFormValues(fields, { code: 'CAFE', name: '카페', aliases: ['a', 'b'] })
    expect(values).toEqual({
      code: 'CAFE',
      name: '카페',
      sortOrder: '',
      parentId: '',
      aliases: 'a, b',
      isActive: '',
      codes: '',
    })
  })

  it('모양이 정해지지 않은 칸은 보기 좋게 펼쳐 넣는다', () => {
    const values = toFormValues(fields, { codes: { defaultAirport: 'ICN' } })
    expect(values.codes).toBe('{\n  "defaultAirport": "ICN"\n}')
  })

  it('등록(행 없음)이면 전부 빈 칸이다', () => {
    expect(toFormValues(fields, null).name).toBe('')
  })
})

describe('toResourceBody', () => {
  it('쉼표로 적은 별칭을 배열로 되돌린다', () => {
    const body = toResourceBody(fields, { name: '강릉', aliases: '강능, gangneung , ' }, 'create')
    expect(body.aliases).toEqual(['강능', 'gangneung'])
  })

  it('비운 숫자 칸은 보내지 않는다 — null 이면 서버가 거절한다', () => {
    const body = toResourceBody(fields, { name: '강릉', sortOrder: '' }, 'create')
    expect('sortOrder' in body).toBe(false)
  })

  it('비울 수 있는 숫자 칸은 고칠 때만 null 로 보내 지운다', () => {
    const level: ResourceField[] = [
      { key: 'priceLevel', label: '가격대', type: 'number', clearable: true },
    ]
    expect(toResourceBody(level, { priceLevel: '' }, 'edit')).toEqual({ priceLevel: null })
    expect(toResourceBody(level, { priceLevel: '' }, 'create')).toEqual({})
  })

  it('비운 글자 칸은 null 로 보내 지운다', () => {
    const body = toResourceBody(fields, { name: '강릉', aliases: '' }, 'create')
    expect(body.aliases).toBeNull()
  })

  it('고칠 때는 바꿀 수 없는 칸을 빼고 보낸다', () => {
    const body = toResourceBody(fields, { code: 'CAFE', name: '카페' }, 'edit')
    expect('code' in body).toBe(false)
    expect(body.name).toBe('카페')
  })

  it('등록할 때는 바꿀 수 없는 칸도 보낸다', () => {
    expect(toResourceBody(fields, { code: 'CAFE', name: '카페' }, 'create').code).toBe('CAFE')
  })

  it('숫자 칸은 숫자로 보낸다', () => {
    expect(toResourceBody(fields, { name: 'x', parentId: '7' }, 'create').parentId).toBe(7)
  })

  it('참/거짓은 글자가 아니라 참거짓으로 보낸다', () => {
    expect(toResourceBody(fields, { name: 'x', isActive: 'false' }, 'create').isActive).toBe(false)
    expect(toResourceBody(fields, { name: 'x', isActive: 'true' }, 'create').isActive).toBe(true)
  })

  it('비운 참/거짓 칸은 보내지 않는다 — 서버 기본값을 덮지 않는다', () => {
    expect('isActive' in toResourceBody(fields, { name: 'x', isActive: '' }, 'create')).toBe(false)
  })

  it('비운 "고른 값" 칸도 보내지 않는다 — null 은 받는 값이 아니다', () => {
    const withEnum = [...fields, { key: 'verify', label: '검수', type: 'enum' as const }]
    expect('verify' in toResourceBody(withEnum, { name: 'x', verify: '' }, 'create')).toBe(false)
  })

  it('JSON 칸은 파싱해서 보낸다', () => {
    const body = toResourceBody(fields, { name: 'x', codes: '{"defaultAirport":"ICN"}' }, 'create')
    expect(body.codes).toEqual({ defaultAirport: 'ICN' })
  })
})

describe('validateResourceForm', () => {
  it('꼭 적어야 하는 칸이 비면 막는다', () => {
    const errors = validateResourceForm(fields, { code: 'CAFE', name: '  ' }, 'create')
    expect(errors.name).toBeTruthy()
  })

  it('고칠 때는 바꿀 수 없는 칸을 따지지 않는다', () => {
    const errors = validateResourceForm(fields, { name: '카페' }, 'edit')
    expect(errors).toEqual({})
  })

  it('숫자 칸에 글자를 적으면 막는다', () => {
    const errors = validateResourceForm(fields, { code: 'C', name: 'n', sortOrder: '삼' }, 'create')
    expect(errors.sortOrder).toBeTruthy()
  })

  it('JSON 이 아닌 글을 적으면 보내기 전에 막는다 — 보내면 파싱에서 터진다', () => {
    const errors = validateResourceForm(fields, { code: 'C', name: 'n', codes: '{oops' }, 'create')
    expect(errors.codes).toBeTruthy()
  })
})
