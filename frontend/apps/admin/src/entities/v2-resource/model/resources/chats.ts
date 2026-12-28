import type { V2ResourceConfig } from '../types'

const ROLE_LABELS: Record<string, string> = { USER: '사용자', ASSISTANT: '봇' }

/** 봇이 남긴 대화·코스 기록. 사람이 만들지 않는다. */

export const CHAT_SESSIONS: V2ResourceConfig = {
  key: 'chat-sessions',
  label: '대화',
  group: '기록',
  ops: 'read-delete',
  description: '카카오 사용자와 주고받은 대화 묶음. 지우면 그 안의 메시지도 함께 사라진다.',
  path: '/api/v2/admin/chat-sessions',
  itemPath: '/api/v2/admin/chat-sessions/{id}',
  idKey: 'id',
  titleKey: 'id',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'userId', label: '사용자', format: 'code', class: 'max-w-[14rem] truncate' },
    { key: 'createdAt', label: '시작', format: 'datetime', class: 'whitespace-nowrap' },
    { key: 'lastActiveAt', label: '마지막', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [{ key: 'userId', label: '사용자 id', type: 'text' }],
  sorts: [
    { value: 'recent', label: '마지막 발화순' },
    { value: 'created', label: '시작순' },
  ],
  searchable: false,
}

export const CHAT_MESSAGES: V2ResourceConfig = {
  key: 'chat-messages',
  label: '대화 메시지',
  group: '기록',
  ops: 'read',
  description: '발화 한 줄씩. 분석 결과(parsedQuery)와 추천한 장소가 함께 남는다.',
  path: '/api/v2/admin/chat-messages',
  itemPath: null,
  idKey: 'id',
  titleKey: 'content',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'sessionId', label: '대화', align: 'right' },
    { key: 'role', label: '누가', labels: ROLE_LABELS },
    { key: 'content', label: '내용', class: 'max-w-[24rem] truncate' },
    { key: 'rewrittenQuery', label: '다시 쓴 질의', class: 'max-w-[16rem] truncate' },
    { key: 'placeIds', label: '추천', format: 'list' },
    { key: 'createdAt', label: '시각', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    { key: 'sessionId', label: '대화 id', type: 'number' },
    {
      key: 'role',
      label: '누가',
      type: 'enum',
      options: ['USER', 'ASSISTANT'],
      optionLabels: ROLE_LABELS,
    },
  ],
  sorts: [
    { value: 'order', label: '말한 차례' },
    { value: 'recent', label: '최근순' },
  ],
  searchable: true,
}

export const COURSES: V2ResourceConfig = {
  key: 'courses',
  label: '코스',
  group: '기록',
  ops: 'read-delete',
  description: '사용자가 저장한 코스. 방문 순서는 "코스 방문 순서" 에 있다.',
  path: '/api/v2/admin/courses',
  itemPath: '/api/v2/admin/courses/{id}',
  idKey: 'id',
  titleKey: 'title',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'title', label: '제목' },
    {
      key: 'regionId',
      label: '지역',
      nameKey: 'regionName',
    },
    { key: 'days', label: '일수', align: 'right' },
    { key: 'userId', label: '사용자', format: 'code', class: 'max-w-[14rem] truncate' },
    { key: 'userQuery', label: '발화', class: 'max-w-[18rem] truncate' },
    { key: 'createdAt', label: '저장', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    { key: 'userId', label: '사용자 id', type: 'text' },
    {
      key: 'regionId',
      label: '지역',
      type: 'number',
      optionsFrom: { resource: 'regions', value: 'id', label: 'name' },
    },
  ],
  sorts: [{ value: 'recent', label: '최근순' }],
  searchable: false,
}

export const COURSE_ITEMS: V2ResourceConfig = {
  key: 'course-items',
  label: '코스 방문 순서',
  group: '기록',
  ops: 'read',
  description: '코스 안에서 며칠째, 그날 몇 번째로 가는지.',
  path: '/api/v2/admin/course-items',
  itemPath: null,
  idKey: 'id',
  titleKey: 'id',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'courseId', label: '코스', align: 'right' },
    { key: 'placeId', label: '장소', align: 'right' },
    { key: 'dayNo', label: '며칠째', align: 'right' },
    { key: 'seq', label: '그날 순서', align: 'right' },
    { key: 'startTime', label: '시작', class: 'whitespace-nowrap' },
    { key: 'reason', label: '추천 이유', class: 'max-w-[20rem] truncate' },
  ],
  fields: [],
  filters: [
    { key: 'courseId', label: '코스 id', type: 'number' },
    { key: 'placeId', label: '장소 id', type: 'number' },
  ],
  sorts: [{ value: 'order', label: '방문 차례' }],
  searchable: false,
}
