import { describe, expect, it } from 'vitest'

import type { ResourceField } from '@/entities/v2-resource'

import { toFormValues, toResourceBody, validateResourceForm } from './form'

const fields: ResourceField[] = [
  { key: 'code', label: '코드', type: 'text', required: true, immutable: true },
  { key: 'name', label: '이름', type: 'text', required: true },
  { key: 'sortOrder', label: '순서', type: 'number' },
  { key: 'parentId', label: '상위', type: 'number' },
  { key: 'aliases', label: '별칭', type: 'tags' },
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
    })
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
})
