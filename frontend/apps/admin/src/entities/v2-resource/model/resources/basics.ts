import type { ResourceOptionsSource, V2ResourceConfig } from '../types'

/** 지역 단계. 서버 `REGION_LEVELS` 와 같은 순서다. */
export const REGION_LEVELS = ['COUNTRY', 'STATE', 'CITY', 'DISTRICT'] as const

export const REGION_LEVEL_LABELS: Record<string, string> = {
  COUNTRY: '나라',
  STATE: '도·주',
  CITY: '도시',
  DISTRICT: '구역',
}

/** 지역은 자기 자신에서 상위 지역을 고른다. */
const REGION_OPTIONS: ResourceOptionsSource = { resource: 'regions', value: 'id', label: 'name' }
const TAG_TYPE_OPTIONS: ResourceOptionsSource = {
  resource: 'tag-types',
  value: 'code',
  label: 'name',
}

export const REGIONS: V2ResourceConfig = {
  key: 'regions',
  label: '지역',
  group: '메타데이터',
  ops: 'full',
  description:
    '나라 > 도(주) > 도시 > 구역. 장소는 지역 아래에 들어간다. 별칭은 사용자가 부르는 다른 이름이다(강능, gangneung).',
  path: '/api/v2/admin/regions',
  itemPath: '/api/v2/admin/regions/{id}',
  idKey: 'id',
  titleKey: 'name',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'name', label: '이름' },
    { key: 'level', label: '단계', class: 'whitespace-nowrap', labels: REGION_LEVEL_LABELS },
    { key: 'countryCode', label: '나라', format: 'country' },
    { key: 'parentId', label: '상위 id', align: 'right' },
    { key: 'aliases', label: '별칭', format: 'list' },
    { key: 'createdAt', label: '등록', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [
    { key: 'name', label: '이름', type: 'text', required: true },
    {
      key: 'level',
      label: '단계',
      type: 'enum',
      required: true,
      options: REGION_LEVELS,
      optionLabels: REGION_LEVEL_LABELS,
    },
    {
      key: 'countryCode',
      label: '나라 코드',
      type: 'text',
      required: true,
      hint: 'ISO 3166-1 두 글자 (KR, JP)',
    },
    {
      key: 'parentId',
      label: '상위 지역',
      type: 'number',
      optionsFrom: REGION_OPTIONS,
      clearable: true,
      hint: '나라면 비워 둔다',
    },
    { key: 'aliases', label: '별칭', type: 'tags', hint: '쉼표로 나눠 적는다' },
    { key: 'timezone', label: '시간대', type: 'text', hint: '영업시간 기준 (Asia/Seoul)' },
    { key: 'currency', label: '통화', type: 'text', hint: 'ISO 4217 세 글자 (KRW)' },
  ],
  filters: [
    {
      key: 'level',
      label: '단계',
      type: 'enum',
      options: REGION_LEVELS,
      optionLabels: REGION_LEVEL_LABELS,
    },
    { key: 'countryCode', label: '나라 코드', type: 'text' },
    { key: 'parentId', label: '상위 지역', type: 'number', optionsFrom: REGION_OPTIONS },
  ],
  sorts: [
    { value: 'name', label: '이름순' },
    { value: 'id', label: 'id순' },
    { value: 'recent', label: '최근 등록순' },
  ],
  searchable: true,
  maxPageSize: 1000,
}

export const CATEGORIES: V2ResourceConfig = {
  key: 'categories',
  label: '카테고리',
  group: '메타데이터',
  ops: 'full',
  description:
    '장소 종류. 코드는 대문자로 쓰고 한 번 정하면 바꿀 수 없다 — 장소가 코드로 가리킨다.',
  path: '/api/v2/admin/categories',
  itemPath: '/api/v2/admin/categories/{id}',
  idKey: 'code',
  titleKey: 'name',
  columns: [
    { key: 'code', label: '코드', format: 'code' },
    { key: 'name', label: '이름' },
    { key: 'sortOrder', label: '보여줄 순서', align: 'right' },
  ],
  fields: [
    { key: 'code', label: '코드', type: 'text', required: true, immutable: true, hint: '대문자' },
    { key: 'name', label: '이름', type: 'text', required: true },
    { key: 'sortOrder', label: '보여줄 순서', type: 'number' },
  ],
  filters: [],
  sorts: [
    { value: 'order', label: '보여줄 순서' },
    { value: 'code', label: '코드순' },
  ],
  searchable: false,
}

export const TAG_TYPES: V2ResourceConfig = {
  key: 'tag-types',
  label: '태그 종류',
  group: '메타데이터',
  ops: 'full',
  description: '태그를 묶는 갈래 (분위기, 동행 따위). 코드는 대문자로 쓴다.',
  path: '/api/v2/admin/tag-types',
  itemPath: '/api/v2/admin/tag-types/{id}',
  idKey: 'code',
  titleKey: 'name',
  columns: [
    { key: 'code', label: '코드', format: 'code' },
    { key: 'name', label: '이름' },
  ],
  fields: [
    { key: 'code', label: '코드', type: 'text', required: true, immutable: true, hint: '대문자' },
    { key: 'name', label: '이름', type: 'text', required: true },
  ],
  filters: [],
  sorts: [{ value: 'code', label: '코드순' }],
  searchable: false,
}

export const TAGS: V2ResourceConfig = {
  key: 'tags',
  label: '태그',
  group: '메타데이터',
  ops: 'full',
  description: '장소와 지역에 붙는 느낌·동행 표시. 추천 점수를 매길 때 쓴다.',
  path: '/api/v2/admin/tags',
  itemPath: '/api/v2/admin/tags/{id}',
  idKey: 'id',
  titleKey: 'name',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'type', label: '종류', nameKey: 'typeName' },
    { key: 'name', label: '이름' },
  ],
  fields: [
    { key: 'type', label: '종류', type: 'text', required: true, optionsFrom: TAG_TYPE_OPTIONS },
    { key: 'name', label: '이름', type: 'text', required: true },
  ],
  filters: [{ key: 'type', label: '종류', type: 'text', optionsFrom: TAG_TYPE_OPTIONS }],
  sorts: [
    { value: 'type', label: '종류순' },
    { value: 'name', label: '이름순' },
    { value: 'id', label: 'id순' },
  ],
  searchable: true,
}

export const FACILITIES: V2ResourceConfig = {
  key: 'facilities',
  label: '시설',
  group: '메타데이터',
  ops: 'full',
  description:
    '장소에 있고 없음을 확인하는 것 (주차, 반려동물). 사용자가 조건으로 말하면 없는 곳을 뺀다.',
  path: '/api/v2/admin/facilities',
  itemPath: '/api/v2/admin/facilities/{id}',
  idKey: 'id',
  titleKey: 'name',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'name', label: '이름' },
  ],
  fields: [{ key: 'name', label: '이름', type: 'text', required: true }],
  filters: [],
  sorts: [
    { value: 'name', label: '이름순' },
    { value: 'id', label: 'id순' },
  ],
  searchable: true,
}
