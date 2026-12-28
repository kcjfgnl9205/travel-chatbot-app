import { PLACE_FIELDS, mergeDetails, splitDetails, type Place } from '@/entities/v2-place'
import {
  toFormValues,
  toResourceBody,
  validateResourceForm,
  type FormErrors,
  type FormValues,
  type ResourceBody,
  type ResourceField,
} from '@/entities/v2-resource'

/** 표시용 정보(`details`)를 풀어 적는 칸. 서버에는 없는 이름이라 보내기 전에 합친다. */
const DETAIL_FIELDS: ResourceField[] = [
  { key: 'detailsArea', label: '세부 지역', type: 'text', hint: '카드의 지역 옆에 나간다 (안목)' },
  { key: 'detailsBreakTime', label: '브레이크타임', type: 'text', hint: '15:00-17:00' },
  { key: 'detailsMenu', label: '대표 메뉴', type: 'multiline', hint: '한 줄에 하나씩' },
  {
    key: 'details',
    label: '그 밖의 표시용 정보',
    type: 'json',
    hint: '위 칸에 없는 것만. 보통은 비워 둔다',
  },
]

/** 장소 폼의 칸. JSON 한 칸(`details`) 대신 풀어 놓은 칸들을 쓴다. */
export const PLACE_FORM_FIELDS: ResourceField[] = [
  ...PLACE_FIELDS.filter((field) => field.key !== 'details'),
  ...DETAIL_FIELDS,
]

export function toPlaceFormValues(place: Place | null): FormValues {
  const { area, menu, breakTime, rest } = splitDetails(place?.details)
  return {
    ...toFormValues(PLACE_FORM_FIELDS, place),
    detailsArea: area,
    detailsBreakTime: breakTime,
    detailsMenu: menu.join('\n'),
    details: Object.keys(rest).length ? JSON.stringify(rest, null, 2) : '',
  }
}

export function validatePlaceForm(values: FormValues, mode: 'create' | 'edit'): FormErrors {
  const errors = validateResourceForm(PLACE_FORM_FIELDS, values, mode)
  const raw = (values.details ?? '').trim()
  if (raw && !errors.details) {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      errors.details = '{ } 모양으로 적습니다.'
    }
  }
  return errors
}

export function toPlaceBody(values: FormValues, mode: 'create' | 'edit'): ResourceBody {
  const { detailsArea, detailsBreakTime, detailsMenu, details, ...body } = toResourceBody(
    PLACE_FORM_FIELDS,
    values,
    mode,
  )
  return {
    ...body,
    details: mergeDetails({
      area: String(detailsArea ?? ''),
      breakTime: String(detailsBreakTime ?? ''),
      menu: String(detailsMenu ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      rest: (details ?? {}) as Record<string, unknown>,
    }),
  }
}
