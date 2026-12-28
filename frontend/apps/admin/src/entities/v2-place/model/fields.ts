import type { ResourceField } from '@/entities/v2-resource'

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
  { key: 'imageSource', label: '사진 출처', type: 'text', hint: '사진을 바꾸면 함께 고친다' },
  { key: 'description', label: '설명', type: 'multiline', hint: '임베딩 문장에 들어간다' },
  { key: 'address', label: '주소', type: 'text' },
  { key: 'lat', label: '위도', type: 'number', required: true },
  { key: 'lng', label: '경도', type: 'number', required: true },
  {
    key: 'priceLevel',
    label: '가격대',
    type: 'number',
    hint: '1(저렴)~4(고가), 그 지역 물가 기준',
  },
  { key: 'stayMinutes', label: '머무는 시간', type: 'number', hint: '분' },
  { key: 'indoor', label: '실내인가', type: 'boolean', hint: '비 오는 날 고를 때 쓴다' },
  { key: 'popularity', label: '인기도', type: 'number', hint: '0~1' },
  { key: 'isActive', label: '추천에 쓰나', type: 'boolean', hint: '폐업하면 끈다 — 지우지 않는다' },
  { key: 'verifyStatus', label: '검수', type: 'enum', options: VERIFY_STATUSES },
  { key: 'source', label: '출처', type: 'text', hint: 'manual, tourapi …' },
  { key: 'sourceId', label: '출처 id', type: 'text' },
  { key: 'details', label: '표시용 정보', type: 'json', hint: '대표메뉴, area, breakTime 등' },
]

/** 숙소 상세 (`PUT places/{id}/stay`). */
export const STAY_FIELDS: ResourceField[] = [
  { key: 'stayType', label: '숙소 종류', type: 'enum', required: true, options: STAY_TYPES },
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
  },
  { key: 'admissionFee', label: '입장료', type: 'number', hint: '원 — 무료면 0' },
  { key: 'needBooking', label: '예약이 필요한가', type: 'boolean' },
  { key: 'bestTime', label: '가기 좋은 때', type: 'text', hint: '일출, 오후 …' },
  { key: 'officialUrl', label: '공식 홈페이지', type: 'text' },
]

/** 목록 위 조건. 공용 필터 줄(`ResourceFormField`)이 그대로 그린다. */
export const PLACE_FILTERS: ResourceField[] = [
  {
    key: 'regionId',
    label: '지역',
    type: 'number',
    optionsFrom: { resource: 'regions', value: 'id', label: 'name' },
  },
  {
    key: 'category',
    label: '종류',
    type: 'text',
    optionsFrom: { resource: 'categories', value: 'code', label: 'name' },
  },
  { key: 'verifyStatus', label: '검수', type: 'enum', options: VERIFY_STATUSES },
  { key: 'isActive', label: '추천에 쓰나', type: 'boolean' },
]

/** 목록 정렬. 서버가 받는 값과 같다. */
export const PLACE_SORTS = [
  { value: 'recent', label: '최근 등록순' },
  { value: 'name', label: '이름순' },
  { value: 'popularity', label: '인기순' },
  { value: 'updated', label: '최근 수정순' },
] as const
