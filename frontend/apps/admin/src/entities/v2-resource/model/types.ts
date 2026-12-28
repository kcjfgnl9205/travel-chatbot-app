import type { components } from '@/shared/api'

/**
 * v2 관리 API 가 여는 표 중 **목록·등록·수정·삭제가 모두 열린** 메타데이터들
 * (서버 `resources.ts` 의 `ops: 'full'`). 생김새가 같아 화면 하나가 함께 쓴다.
 */
export type V2ResourceKey =
  // 메타데이터 — 사람이 채운다
  | 'regions'
  | 'categories'
  | 'tag-types'
  | 'tags'
  | 'facilities'
  // 장소에 딸린 것
  | 'place-links'
  | 'room-types'
  // 항공권
  | 'flight-cities'
  | 'flight-airports'
  | 'flight-batch-routes'
  | 'flight-month-prices'
  // 기록 — 봇이 남긴다
  | 'flight-searches'
  | 'outbound-links'
  | 'affiliate-links'
  | 'place-fill-logs'
  | 'chat-sessions'
  | 'chat-messages'
  | 'courses'
  | 'course-items'

/** 사이드바에서 묶이는 갈래. */
export type V2ResourceGroup = '메타데이터' | '장소' | '항공권' | '기록'

/**
 * 그 표에 열린 동작. 서버 `resources.ts` 의 `ops` 와 같다.
 *
 * - `full`        목록 · 하나 · 등록 · 수정 · 삭제
 * - `read-delete` 목록 · 하나 · 삭제 (기록·캐시 — 사람이 만들지 않는다)
 * - `read`        목록 · 하나 (기록)
 */
export type V2ResourceOps = 'full' | 'read-delete' | 'read'

/** 목록 경로(GET). 등록(POST)이 열린 표는 같은 주소를 쓴다. */
export type V2ListPath = `/api/v2/admin/${V2ResourceKey}`

/** 등록·수정이 열린 표의 경로. 생김새가 같아 한 함수가 다 부를 수 있다. */
export type V2CrudPath = `/api/v2/admin/${
  | 'regions'
  | 'categories'
  | 'tag-types'
  | 'tags'
  | 'facilities'
  | 'place-links'
  | 'room-types'
  | 'flight-cities'
  | 'flight-airports'
  | 'flight-batch-routes'}`

/** 한 줄 경로. 수정(PATCH)·삭제(DELETE)가 쓴다. */
export type V2CrudItemPath = `${V2CrudPath}/{id}`

/** 삭제만 열린 표까지 포함한 한 줄 경로. */
export type V2DeletePath = `/api/v2/admin/${
  | 'flight-month-prices'
  | 'affiliate-links'
  | 'chat-sessions'
  | 'courses'}/{id}`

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
  /**
   * `tags` 는 쉼표로 나눠 문자열 배열로, `json` 은 적은 그대로 파싱해 보낸다
   * (판매처별 코드처럼 모양이 정해지지 않은 칸). `month` 는 달력에서 고르고 YYYY-MM 으로 보낸다.
   */
  type: 'text' | 'multiline' | 'number' | 'enum' | 'tags' | 'boolean' | 'json' | 'month'
  required?: boolean
  /** 등록할 때만 받는 칸. 서버가 수정을 막는다(코드를 장소가 가리키므로). */
  immutable?: boolean
  options?: readonly string[]
  /** 고정 선택지를 코드 대신 보여 줄 말. 없는 코드는 그대로 나온다. */
  optionLabels?: Record<string, string>
  /** 서버가 null 을 받는 숫자·참거짓 칸. 고칠 때 비우면 지운다는 뜻으로 null 을 보낸다. */
  clearable?: boolean
  /** 다른 표에서 고른다. 그 표를 통째로 불러 선택지로 쓴다. */
  optionsFrom?: ResourceOptionsSource
  hint?: string
  /** 화면에서만 쓰는 필터. 다른 필터의 선택지만 좁히고 서버로는 보내지 않는다. */
  localOnly?: boolean
  /** 필터 줄 번호(0부터). 같은 번호끼리 한 줄에 놓는다 — 출발 / 도착 / 그 밖처럼 묶을 때. */
  row?: number
}

/** 선택지를 가져올 표와, 그 행에서 값·이름으로 쓸 칸. */
export interface ResourceOptionsSource {
  resource: V2ResourceKey
  value: string
  label: string
  /** 목록 조회에 덧붙일 조건 — 예) 출발 도시는 국내만 `{ countryCode: 'KR' }` */
  query?: Record<string, string>
  /**
   * 조회 조건을 같은 줄의 다른 필터 값에서 가져온다 — `{ countryCode: 'originCountry' }` 는
   * 출발 나라를 고르면 그 나라 도시만 부른다. 그 필터가 비면 조건 없이 다 부른다.
   */
  queryFrom?: Record<string, string>
  /** `country` 면 이름 칸의 나라 코드를 한글 나라 이름으로 보여 준다 (KR → 대한민국). */
  labelFormat?: 'country'
}

/** 표의 칸 하나. `format` 이 없으면 값을 그대로 쓴다. */
export interface ResourceColumn {
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
  class?: string
  /**
   * `datetime` UTC 시각 · `list` 문자열 배열 · `code` 고정폭 ·
   * `bool` 예/아니오 · `json` 한 줄로 누른 JSON · `country` 나라 코드를 한글 이름으로(KR → 대한민국)
   */
  format?: 'datetime' | 'list' | 'code' | 'bool' | 'json' | 'country'
  /** 값 대신 보여 줄 이름 (CITY → 도시). 없는 값은 그대로 보인다. */
  labels?: Record<string, string>
  /**
   * 값 대신 보여 줄 이름이 든 칸 — 서버가 목록 행에 같이 실어 준다(`regionId` → `regionName`).
   * 이름이 비면 값 그대로. 예전처럼 다른 표를 통째로 받아 짝을 맞추지 않는다.
   */
  nameKey?: string
  /** `nameKey` 의 이름 뒤에 값을 괄호로 붙인다 — "서울 (SEL)" */
  withValue?: boolean
}

export interface ResourceSort {
  value: string
  label: string
}

/** 표 하나를 화면이 그릴 수 있을 만큼 적어 둔 것. 서버에 표가 늘면 여기에 한 벌 더한다. */
interface ResourceBase {
  key: V2ResourceKey
  /** 사이드바·브레드크럼·제목에 쓰는 이름 */
  label: string
  description: string
  group: V2ResourceGroup
  /** 행을 사람에게 보여줄 때 쓰는 이름 칸 (삭제 확인 문구). */
  titleKey: string
  columns: ResourceColumn[]
  /** 등록·수정 폼의 칸. 사람이 만들지 않는 표는 빈 배열이다. */
  fields: ResourceField[]
  filters: ResourceField[]
  /** 첫 항목은 서버 기본 정렬 — 정렬을 안 보냈을 때 그 버튼을 고른 것으로 보여 준다. */
  sorts: ResourceSort[]
  /** 이름 앞부분 검색(`q`)을 받나 */
  searchable: boolean
  /**
   * 한 장에 받을 수 있는 줄 수. 서버 기본 상한은 100 이고, 드롭다운·현황처럼 **전체**가 필요한
   * 표만 1000 까지 열어 두었다(넘기면 400). 비우면 100.
   */
  maxPageSize?: number
}

/**
 * 설정은 `ops` 로 갈린다. 그래야 **보기만 되는 표에 등록을 부르는 코드가 컴파일에서 막힌다** —
 * `path` 가 등록이 열린 주소인지 타입이 알고 있기 때문이다.
 */
export type V2ResourceConfig = FullResource | DeletableResource | ReadOnlyResource

/** 목록 · 하나 · 등록 · 수정 · 삭제 */
export interface FullResource extends ResourceBase {
  ops: 'full'
  path: V2CrudPath
  itemPath: V2CrudItemPath
  /** 수정·삭제 주소의 `{id}` 가 되는 칸. */
  idKey: string
}

/** 목록 · 하나 · 삭제 (기록·캐시 — 사람이 만들지 않는다) */
export interface DeletableResource extends ResourceBase {
  ops: 'read-delete'
  path: V2ListPath
  itemPath: V2DeletePath
  idKey: string
}

/** 목록 · 하나 (기록) */
export interface ReadOnlyResource extends ResourceBase {
  ops: 'read'
  path: V2ListPath
  itemPath: null
  /** 줄을 가리키는 칸. 키가 여럿이라 하나로 가리킬 수 없으면 `null`. */
  idKey: string | null
}
