import type { components } from '@/shared/api'

/**
 * v2 관리 API 가 여는 표 중 **목록·등록·수정·삭제가 모두 열린** 기준 목록들
 * (서버 `resources.ts` 의 `ops: 'full'`). 생김새가 같아 화면 하나가 함께 쓴다.
 */
export type V2ResourceKey = 'regions' | 'categories' | 'tag-types' | 'tags' | 'facilities'

/** 목록 경로. 등록(POST)과 목록(GET)이 같은 주소다. */
export type V2CrudPath =
  | '/api/v2/admin/regions'
  | '/api/v2/admin/categories'
  | '/api/v2/admin/tag-types'
  | '/api/v2/admin/tags'
  | '/api/v2/admin/facilities'

/** 한 줄 경로. 수정(PATCH)·삭제(DELETE)가 쓴다. */
export type V2CrudItemPath = `${V2CrudPath}/{id}`

/** 표마다 칸이 달라 화면은 설정(`columns`)으로만 읽는다. */
export type ResourceRow = Record<string, unknown>

/** 등록·수정 본문. 칸 구성은 설정(`fields`)이 정한다. */
export type ResourceBody = Record<string, unknown>

export type Pagination = components['schemas']['PaginationDto']

/**
 * 폼 한 칸이자 필터 한 칸. 서버 본문(`V2*CreateBody`)의 칸 하나에 대응한다.
 *
 * 필터로 쓸 때 `required`·`immutable` 은 보지 않는다 — 같은 모양을 두 벌 두지 않으려고
 * 한 타입을 함께 쓴다.
 */
export interface ResourceField {
  key: string
  label: string
  /** `tags` 는 쉼표로 나눠 문자열 배열로 보낸다 (지역 별칭처럼). */
  type: 'text' | 'number' | 'enum' | 'tags'
  required?: boolean
  /** 등록할 때만 받는 칸. 서버가 수정을 막는다(코드를 장소가 가리키므로). */
  immutable?: boolean
  options?: readonly string[]
  /** 다른 표에서 고른다. 그 표를 통째로 불러 선택지로 쓴다. */
  optionsFrom?: ResourceOptionsSource
  hint?: string
}

/** 선택지를 가져올 표와, 그 행에서 값·이름으로 쓸 칸. */
export interface ResourceOptionsSource {
  resource: V2ResourceKey
  value: string
  label: string
}

/** 표의 칸 하나. `format` 이 없으면 값을 그대로 쓴다. */
export interface ResourceColumn {
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
  class?: string
  /** `datetime` UTC 시각 · `list` 문자열 배열 · `code` 고정폭 */
  format?: 'datetime' | 'list' | 'code'
  /** 값 대신 보여 줄 이름 (CITY → 도시). 없는 값은 그대로 보인다. */
  labels?: Record<string, string>
}

export interface ResourceSort {
  value: string
  label: string
}

/** 표 하나를 화면이 그릴 수 있을 만큼 적어 둔 것. 서버에 표가 늘면 여기에 한 벌 더한다. */
export interface V2ResourceConfig {
  key: V2ResourceKey
  /** 사이드바·브레드크럼·제목에 쓰는 이름 */
  label: string
  description: string
  path: V2CrudPath
  itemPath: V2CrudItemPath
  /** 행을 가리키는 칸. 수정·삭제 주소의 `{id}` 가 된다. */
  idKey: string
  /** 행을 사람에게 보여줄 때 쓰는 이름 칸 (삭제 확인 문구). */
  titleKey: string
  columns: ResourceColumn[]
  fields: ResourceField[]
  filters: ResourceField[]
  sorts: ResourceSort[]
  /** 이름 앞부분 검색(`q`)을 받나 */
  searchable: boolean
}
