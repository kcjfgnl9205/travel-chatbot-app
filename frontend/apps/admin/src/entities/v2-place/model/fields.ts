import type { ResourceField } from '@/entities/v2-resource'

import { ATTRACTION_TYPE_LABELS, STAY_TYPE_LABELS, VERIFY_STATUS_LABELS } from '../lib/labels'

import { ATTRACTION_TYPES, STAY_TYPES, VERIFY_STATUSES } from './types'

/**
 * 장소 폼의 칸. 공용 폼 기계(`entities/v2-resource`)가 그대로 그린다 — 장소만
 * 화면이 다른 것은 딸린 것(영업시간·태그·시설)이지, 기본 정보 칸은 다르지 않다.
 */
export const PLACE_FIELDS: ResourceField[] = [
  { key: 'name', label: '이름', type: 'text', required: true },
  {
    key: 'regionId',
    label: '지역',
    type: 'number',
    required: true,
    optionsFrom: { resource: 'regions', value: 'id', label: 'name' },
  },
  {
    key: 'category',
    label: '종류',
    type: 'text',
    required: true,
    optionsFrom: { resource: 'categories', value: 'code', label: 'name' },
  },
  { key: 'nameLocal', label: '현지어 이름', type: 'text' },
  { key: 'nameEn', label: '영문 이름', type: 'text', hint: '사진을 찾을 때 쓴다' },
  { key: 'imageUrl', label: '썸네일', type: 'text', hint: 'https 주소. 비우면 사진 없이 나간다' },
  { key: 'imageSource', label: '사진 출처', type: 'text', hint: '사진만 바꾸면 비워진다' },
  { key: 'description', label: '설명', type: 'multiline', hint: '임베딩 문장에 들어간다' },
  { key: 'address', label: '주소', type: 'text' },
  { key: 'lat', label: '위도', type: 'number', required: true },
  { key: 'lng', label: '경도', type: 'number', required: true },
  {
    key: 'priceLevel',
    label: '가격대',
    type: 'number',
    clearable: true,
    hint: '1(저렴)~4(고가), 그 지역 물가 기준',
  },
  { key: 'stayMinutes', label: '머무는 시간', type: 'number', hint: '분', clearable: true },
  {
    key: 'indoor',
    label: '실내인가',
    type: 'boolean',
    hint: '비 오는 날 고를 때 쓴다',
    clearable: true,
  },
  { key: 'popularity', label: '인기도', type: 'number', hint: '0~1' },
  { key: 'isActive', label: '추천에 쓰나', type: 'boolean', hint: '폐업하면 끈다 — 지우지 않는다' },
  {
    key: 'verifyStatus',
    label: '검수',
    type: 'enum',
    options: VERIFY_STATUSES,
    optionLabels: VERIFY_STATUS_LABELS,
  },
  { key: 'source', label: '출처', type: 'text', hint: 'manual, tourapi …' },
  { key: 'sourceId', label: '출처 id', type: 'text' },
  { key: 'details', label: '표시용 정보', type: 'json', hint: '대표메뉴, area, breakTime 등' },
]

/** 숙소 상세 (`PUT places/{id}/stay`). */
export const STAY_FIELDS: ResourceField[] = [
  {
    key: 'stayType',
    label: '숙소 종류',
    type: 'enum',
    required: true,
    options: STAY_TYPES,
    optionLabels: STAY_TYPE_LABELS,
  },
  { key: 'starRating', label: '성급', type: 'number', hint: '1~5' },
  { key: 'checkinTime', label: '체크인', type: 'text', hint: 'HH:MM' },
  { key: 'checkoutTime', label: '체크아웃', type: 'text', hint: 'HH:MM' },
  { key: 'minPrice', label: '최저가', type: 'number', hint: '원 — 표시용 참고값' },
]

/** 관광지 상세 (`PUT places/{id}/attraction`). */
export const ATTRACTION_FIELDS: ResourceField[] = [
  {
    key: 'attractionType',
    label: '관광지 종류',
    type: 'enum',
    required: true,
    options: ATTRACTION_TYPES,
    optionLabels: ATTRACTION_TYPE_LABELS,
  },
  { key: 'admissionFee', label: '입장료', type: 'number', hint: '원 — 무료면 0' },
  { key: 'needBooking', label: '예약이 필요한가', type: 'boolean' },
  { key: 'bestTime', label: '가기 좋은 때', type: 'text', hint: '일출, 오후 …' },
  { key: 'officialUrl', label: '공식 홈페이지', type: 'text' },
]

/**
 * 목록 위 조건. 첫 줄은 이름 찾기와 나라 → 지역, 둘째 줄은 나머지(`row`).
 * 나라를 고르면 지역 선택지가 그 나라로 좁혀지고, 나라만 골라도 서버가 그 나라로 거른다.
 */
export const PLACE_FILTERS: ResourceField[] = [
  {
    key: 'countryCode',
    label: '나라',
    type: 'text',
    optionsFrom: {
      resource: 'regions',
      value: 'countryCode',
      label: 'name',
      query: { level: 'COUNTRY' },
    },
    row: 0,
  },
  {
    key: 'regionId',
    label: '지역',
    type: 'number',
    optionsFrom: {
      resource: 'regions',
      value: 'id',
      label: 'name',
      queryFrom: { countryCode: 'countryCode' },
    },
    row: 0,
  },
  {
    key: 'category',
    label: '종류',
    type: 'text',
    optionsFrom: { resource: 'categories', value: 'code', label: 'name' },
    row: 1,
  },
  {
    key: 'verifyStatus',
    label: '검수',
    type: 'enum',
    options: VERIFY_STATUSES,
    optionLabels: VERIFY_STATUS_LABELS,
    row: 1,
  },
  { key: 'isActive', label: '추천에 쓰나', type: 'boolean', row: 1 },
  { key: 'hasImage', label: '썸네일이 있나', type: 'boolean', row: 1 },
]

/** 목록 정렬. 서버가 받는 값과 같다. */
export const PLACE_SORTS = [
  { value: 'recent', label: '최근 등록순' },
  { value: 'name', label: '이름순' },
  { value: 'popularity', label: '인기순' },
  { value: 'updated', label: '최근 수정순' },
] as const
