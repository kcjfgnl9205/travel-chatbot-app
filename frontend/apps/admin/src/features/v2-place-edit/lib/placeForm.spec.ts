import { describe, expect, it } from 'vitest'

import type { Place } from '@/entities/v2-place'

import { toPlaceBody, toPlaceFormValues, validatePlaceForm } from './placeForm'

const place = (details: unknown) => ({ name: '솔숲카페', details }) as unknown as Place

describe('placeForm', () => {
  it('표시용 정보를 칸으로 풀고, 그대로 저장하면 원래대로 합쳐진다', () => {
    const details = {
      area: '안목',
      menu: ['라떼', '빵, 잼'],
      breakTime: '15:00-17:00',
      parking: { fee: 0 },
    }
    const values = toPlaceFormValues(place(details))
    expect(values).toMatchObject({ detailsArea: '안목', detailsMenu: '라떼\n빵, 잼' })
    expect(values.details).not.toContain('안목')

    const body = toPlaceBody(values, 'edit')
    expect(body.details).toEqual(details)
    expect(Object.keys(body)).not.toContain('detailsArea')
  })

  it('모양이 다른 값은 버리지 않는다', () => {
    const details = { area: 3, menu: '라떼' }
    expect(toPlaceBody(toPlaceFormValues(place(details)), 'edit').details).toEqual(details)
  })

  it('다 비우면 null 이다', () => {
    expect(toPlaceBody(toPlaceFormValues(place(null)), 'edit').details).toBeNull()
  })

  it('그 밖의 정보는 { } 모양만 받는다', () => {
    const values = { ...toPlaceFormValues(place(null)), details: '[1]' }
    expect(validatePlaceForm(values, 'edit').details).toContain('{ }')
  })
})
