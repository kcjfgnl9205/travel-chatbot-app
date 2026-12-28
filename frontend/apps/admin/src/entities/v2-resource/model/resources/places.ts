import type { V2ResourceConfig } from '../types'

/**
 * 장소(`v2_places`)에 딸린 표. 장소 자체는 딸린 것이 많아 전용 화면이 맡는다.
 * 여기 둘은 생김새가 평범해 공용 화면이 그대로 쓴다.
 */

export const PLACE_LINKS: V2ResourceConfig = {
  key: 'place-links',
  label: '예약 링크',
  group: '장소',
  ops: 'full',
  description:
    '숙소의 판매처별 상세 페이지 주소. 날짜·인원은 응답을 만들 때 붙이므로 여기에는 넣지 않는다.',
  path: '/api/v2/admin/place-links',
  itemPath: '/api/v2/admin/place-links/{id}',
  idKey: 'id',
  titleKey: 'merchant',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'placeId', label: '장소 id', align: 'right' },
    { key: 'merchant', label: '판매처', format: 'code' },
    { key: 'url', label: '주소', class: 'max-w-[18rem] truncate' },
    { key: 'isActive', label: '쓰나', format: 'bool', class: 'whitespace-nowrap' },
    { key: 'checkedAt', label: '확인', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [
    { key: 'placeId', label: '장소 id', type: 'number', required: true },
    {
      key: 'merchant',
      label: '판매처',
      type: 'text',
      required: true,
      hint: '애드픽을 거쳐도 날짜·인원이 남는 곳만 (trip 등)',
    },
    { key: 'url', label: '주소', type: 'text', required: true, hint: '날짜·인원 없이' },
    { key: 'isActive', label: '응답에 쓰나', type: 'boolean' },
  ],
  filters: [
    { key: 'placeId', label: '장소 id', type: 'number' },
    { key: 'merchant', label: '판매처', type: 'text' },
    { key: 'isActive', label: '쓰나', type: 'boolean' },
  ],
  sorts: [
    { value: 'recent', label: '최근 등록순' },
    { value: 'id', label: 'id순' },
  ],
  searchable: false,
}

export const ROOM_TYPES: V2ResourceConfig = {
  key: 'room-types',
  label: '객실',
  group: '장소',
  ops: 'full',
  description: '숙소의 객실 종류. 1박 참고가는 실시간 요금이 아니라 눈대중용이다.',
  path: '/api/v2/admin/room-types',
  itemPath: '/api/v2/admin/room-types/{id}',
  idKey: 'id',
  titleKey: 'name',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'placeId', label: '장소 id', align: 'right' },
    { key: 'name', label: '이름' },
    { key: 'maxGuests', label: '최대 인원', align: 'right' },
    { key: 'bedType', label: '침대' },
    { key: 'viewType', label: '전망' },
    { key: 'basePrice', label: '1박 참고가', align: 'right' },
  ],
  fields: [
    { key: 'placeId', label: '장소 id', type: 'number', required: true },
    { key: 'name', label: '이름', type: 'text', required: true },
    { key: 'maxGuests', label: '최대 인원', type: 'number', clearable: true },
    { key: 'bedType', label: '침대', type: 'text' },
    { key: 'viewType', label: '전망', type: 'text' },
    { key: 'basePrice', label: '1박 참고가', type: 'number', hint: '원', clearable: true },
  ],
  filters: [{ key: 'placeId', label: '장소 id', type: 'number' }],
  sorts: [{ value: 'id', label: 'id순' }],
  searchable: false,
}
