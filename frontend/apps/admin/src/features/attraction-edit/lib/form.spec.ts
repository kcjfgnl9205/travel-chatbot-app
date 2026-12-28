import { describe, expect, it } from 'vitest'

import { MAX_IMAGE_BYTES, toForm, toPatch, validateForm, validateImageFile } from './form'

const original = toForm({
  name: '오사카성',
  nameEn: 'Osaka Castle',
  area: '주오구',
  imageUrl: null,
})

describe('toForm', () => {
  it('null 은 빈 칸으로 바꾼다', () => {
    expect(original).toEqual({
      name: '오사카성',
      nameEn: 'Osaka Castle',
      area: '주오구',
      imageUrl: '',
    })
  })
})

describe('toPatch', () => {
  it('바뀐 칸만 보낸다', () => {
    expect(toPatch(original, { ...original, name: '오사카 성' })).toEqual({ name: '오사카 성' })
  })

  it('아무것도 안 바뀌면 빈 객체', () => {
    expect(toPatch(original, { ...original, area: ' 주오구 ' })).toEqual({})
  })

  it('비운 칸은 null 로 보내 지운다', () => {
    expect(toPatch(original, { ...original, nameEn: '  ' })).toEqual({ nameEn: null })
  })

  it('새로 채운 칸은 앞뒤 공백을 지워 보낸다', () => {
    expect(toPatch(original, { ...original, imageUrl: ' https://a.com/x.jpg ' })).toEqual({
      imageUrl: 'https://a.com/x.jpg',
    })
  })
})

describe('validateForm', () => {
  it('이름이 비면 오류', () => {
    expect(validateForm({ ...original, name: ' ' }).name).toBeTruthy()
  })

  it('https 가 아닌 사진 주소는 오류', () => {
    expect(validateForm({ ...original, imageUrl: 'http://a.com/x.jpg' }).imageUrl).toBeTruthy()
  })

  it('사진 주소가 비어 있거나 https 면 통과', () => {
    expect(validateForm(original)).toEqual({})
    expect(validateForm({ ...original, imageUrl: 'https://a.com/x.jpg' })).toEqual({})
  })
})

describe('validateImageFile', () => {
  it('JPEG·PNG·WebP 이고 5MB 이하면 통과', () => {
    expect(validateImageFile({ type: 'image/webp', size: MAX_IMAGE_BYTES })).toBeNull()
  })

  it('다른 형식은 거절', () => {
    expect(validateImageFile({ type: 'image/gif', size: 10 })).toMatch('JPEG')
  })

  it('5MB 를 넘으면 거절', () => {
    expect(validateImageFile({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toMatch('5MB')
  })
})
