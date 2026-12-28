import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptions } from '@nestjs/swagger';

import { PaginationDto } from '../../../common/pagination';

/**
 * **관리 API 를 표 정의 하나로 만든다.**
 *
 * v2 는 테이블이 27개다. 테이블마다 컨트롤러·DTO·검사를 손으로 쓰면 같은 코드가
 * 스무 벌 생기고, 사본마다 조금씩 달라진다(v1 의 `text()` 다섯 벌이 그랬다). 그래서
 * 칸 정의(`ColumnDef`)에서 입력 검사, DB 값 변환, 스웨거 스키마를 전부 뽑는다.
 *
 * 장소(`v2_places`)처럼 딸린 표가 많고 규칙이 있는 것은 손으로 쓴 컨트롤러가 맡는다
 * ([places-admin.controller.ts](./places-admin.controller.ts)) — 거기서도 칸 검사는
 * 이 파일의 함수를 쓴다.
 */

export type ColumnType =
  | 'string'
  | 'int'
  | 'number'
  | 'bool'
  | 'enum'
  | 'json'
  | 'time'
  | 'date'
  | 'datetime';

export interface ColumnDef {
  /** DB 칸 이름 (snake_case). */
  column: string;
  /** API 이름. 비우면 camelCase 로 바꾼다. */
  key?: string;
  type: ColumnType;
  description: string;
  example?: unknown;
  /** enum 값. */
  values?: readonly string[];
  /** JSON 칸의 모양. 검사와 스웨거에 쓴다. */
  json?: 'stringArray' | 'numberArray' | 'object' | 'any';
  nullable?: boolean;
  /** 등록할 때 꼭 있어야 한다. */
  required?: boolean;
  /** API 로 쓰지 않는다 (자동 id, 시각, 생성 칸). 응답에만 나온다. */
  readOnly?: boolean;
  /** 등록 때만 쓴다. 수정할 수 없다 (문자열 기본 키). */
  immutable?: boolean;
  maxLength?: number;
  /** https 주소만 받는다 (카카오가 http 이미지를 막는다). */
  https?: boolean;
  min?: number;
  max?: number;
  /** 목록에서 `?key=값` 으로 거를 수 있다. */
  filter?: boolean;
  /**
   * **이 표에 없는 칸 — 다른 표에서 이름을 찾아 붙인다.** id·코드만 있으면 관리 화면이
   * 이름을 보여 주려고 그 표를 통째로 받아 오기 때문이다. 늘 `readOnly`·`nullable` 이고
   * (가리키는 행이 없으면 null), 거르기·찾기·정렬에는 쓰지 않는다. 정의는 `lookupName()`.
   */
  lookup?: Lookup;
}

/** `SELECT {pick} FROM {table} WHERE {match} = 이 표.{from}` */
export interface Lookup {
  /** 이 표의 칸 (region_id, origin_city …). */
  from: string;
  table: string;
  /** 그 표에서 맞춰 볼 칸 (id, code). */
  match: string;
  /** 가져올 칸 (name). */
  pick: string;
}

/** 다른 표의 이름을 붙이는 읽기 전용 칸. */
export function lookupName(column: string, lookup: Lookup, description: string): ColumnDef {
  return { column, type: 'string', description, nullable: true, readOnly: true, lookup };
}

export type ResourceOps = 'read' | 'read-delete' | 'full';

export interface ResourceDef {
  /** DTO 이름의 앞부분 (V2Region → V2RegionDto). */
  name: string;
  /** 경로 (`/api/v2/admin/{path}`). */
  path: string;
  table: string;
  /** 스웨거 묶음 이름. */
  tag: string;
  /** 사람이 읽는 이름 ("지역"). 오류 문구에 쓴다. */
  label: string;
  description: string;
  /** 기본 키 칸. 복합 키 표는 null 이고 목록만 연다. */
  pk: string | null;
  columns: ColumnDef[];
  /** `?q=` 가 앞부분 일치로 찾는 칸. */
  search?: string[];
  /** `?sort=` 값 → ORDER BY. 첫 번째가 기본값이다. 끝에 기본 키를 붙여 페이지가 흔들리지 않게 한다. */
  sorts: Record<string, string>;
  ops: ResourceOps;
  /**
   * 고유 키와 별개로 **혼자서도 겹치면 안 되는** 칸. 겹치면 409.
   * 태그 이름이 그렇다 — DB 고유 키는 (종류, 이름)이지만 LLM 에는 이름만 보낸다.
   */
  unique?: string[];
  /**
   * `?pageSize` 상한. 비우면 100. 관리 화면이 드롭다운·현황을 그리려고 **전부** 받아 가는
   * 표만 올린다 (지역·항공 도시·배치 노선) — 100 줄씩 여러 번 부르지 않게.
   */
  maxPageSize?: number;
}

export const keyOf = (c: ColumnDef): string => c.key ?? camel(c.column);

export function camel(snake: string): string {
  return snake.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

export function columnOf(def: ResourceDef, column: string): ColumnDef {
  const found = def.columns.find((c) => c.column === column);
  if (!found) throw new Error(`${def.table} 에 ${column} 칸 정의가 없다`);
  return found;
}

// ------------------------------------------------------------------ 입력 검사
const TIME = /^([01]\d|2[0-4]):[0-5]\d(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 본문 → DB 에 넣을 값 (`{ db칸: 값 }`).
 *
 * ⚠️ **모르는 키는 400 이다.** 조용히 버리면 `isActve: false` 같은 오타가 "저장됨" 으로
 *    보이는데 아무것도 안 바뀐다. 관리 화면은 그걸 알 방법이 없다.
 */
export function parseBody(
  columns: ColumnDef[],
  body: unknown,
  mode: 'create' | 'update',
): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('본문은 JSON 객체여야 한다');
  }
  const input = body as Record<string, unknown>;
  const problems: string[] = [];
  const out: Record<string, unknown> = {};
  const writable = columns.filter((c) => !c.readOnly && (mode === 'create' || !c.immutable));
  const known = new Map(writable.map((c) => [keyOf(c), c]));

  for (const key of Object.keys(input)) {
    if (!known.has(key)) {
      const ro = columns.find((c) => keyOf(c) === key);
      problems.push(ro ? `${key}: 고칠 수 없는 칸이다` : `${key}: 모르는 칸이다`);
    }
  }
  for (const col of writable) {
    const key = keyOf(col);
    if (!(key in input) || input[key] === undefined) {
      if (mode === 'create' && col.required) problems.push(`${key}: 꼭 있어야 한다`);
      continue;
    }
    const checked = checkValue(col, input[key]);
    if (typeof checked === 'string') problems.push(`${key}: ${checked}`);
    else out[col.column] = checked.value;
  }
  if (mode === 'update' && !problems.length && !Object.keys(out).length) {
    problems.push('고칠 칸이 하나도 없다');
  }
  if (problems.length) throw new BadRequestException(problems);
  return out;
}

/** 값 하나를 검사해 DB 값으로. 틀리면 이유 문자열. */
export function checkValue(col: ColumnDef, value: unknown): { value: unknown } | string {
  if (value === null) {
    return col.nullable ? { value: null } : 'null 일 수 없다';
  }
  switch (col.type) {
    case 'string': {
      if (typeof value !== 'string') return '문자열이어야 한다';
      const trimmed = value.trim();
      if (!trimmed) return col.nullable ? { value: null } : '비어 있을 수 없다';
      if (col.maxLength && trimmed.length > col.maxLength) return `${col.maxLength}자를 넘는다`;
      if (col.https && !/^https:\/\/\S+$/i.test(trimmed)) return 'https 주소여야 한다';
      return { value: trimmed };
    }
    case 'int':
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '숫자여야 한다';
      if (col.type === 'int' && !Number.isInteger(value)) return '정수여야 한다';
      if (col.min !== undefined && value < col.min) return `${col.min} 이상이어야 한다`;
      if (col.max !== undefined && value > col.max) return `${col.max} 이하여야 한다`;
      return { value };
    }
    case 'bool':
      return typeof value === 'boolean' ? { value } : 'true 나 false 여야 한다';
    case 'enum':
      return typeof value === 'string' && col.values?.includes(value)
        ? { value }
        : `${(col.values ?? []).join(' · ')} 중 하나여야 한다`;
    case 'time':
      if (typeof value !== 'string' || !TIME.test(value)) return 'HH:MM 형식이어야 한다';
      if (value.startsWith('24:') && !/^24:00(:00)?$/.test(value)) return '24:00 을 넘을 수 없다';
      return { value: value.length === 5 ? `${value}:00` : value };
    case 'date':
      if (typeof value !== 'string' || !DATE.test(value) || Number.isNaN(Date.parse(value))) {
        return 'YYYY-MM-DD 형식이어야 한다';
      }
      return { value };
    case 'datetime': {
      const t = typeof value === 'string' ? Date.parse(value) : NaN;
      return Number.isNaN(t) ? 'ISO 시각이어야 한다' : { value: new Date(t) };
    }
    case 'json':
      return checkJson(col, value);
  }
}

function checkJson(col: ColumnDef, value: unknown): { value: unknown } | string {
  switch (col.json) {
    case 'stringArray':
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || !v.trim())) {
        return '빈 칸 없는 문자열 배열이어야 한다';
      }
      return { value: JSON.stringify(value.map((v: string) => v.trim())) };
    case 'numberArray':
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'number')) return '숫자 배열이어야 한다';
      return { value: JSON.stringify(value) };
    case 'object':
      if (typeof value !== 'object' || Array.isArray(value)) return 'JSON 객체여야 한다';
      return { value: JSON.stringify(value) };
    default:
      return { value: JSON.stringify(value) };
  }
}

// ------------------------------------------------------------------ 응답 모양
/** DB 행 → API 객체. 정의에 있는 칸만 내보낸다 (해시·임베딩 바이트는 안 나간다). */
export function toApi(columns: ColumnDef[], row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const col of columns) out[keyOf(col)] = fromDb(col, row[col.column]);
  return out;
}

export function fromDb(col: ColumnDef, raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  switch (col.type) {
    case 'date':
      return raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw).slice(0, 10);
    case 'time':
      // 분 단위로 다룬다. 초를 보여줘 봐야 관리 화면에서 헷갈리기만 한다.
      return String(raw).slice(0, 5);
    case 'int':
    case 'number':
      return Number(raw);
    case 'bool':
      return raw === true || raw === 1 || raw === '1';
    case 'json':
      return typeof raw === 'string' ? safeJson(raw) : raw;
    default:
      return raw;
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// ------------------------------------------------------------------ 스웨거
type Ctor = new () => object;

function named(name: string): Ctor {
  const cls = class {};
  Object.defineProperty(cls, 'name', { value: name });
  return cls;
}

function propertyOf(col: ColumnDef, required: boolean): ApiPropertyOptions {
  const base: Record<string, unknown> = {
    description: col.description,
    required,
    nullable: col.nullable ?? false,
  };
  if (col.example !== undefined) base.example = col.example;
  switch (col.type) {
    case 'string':
      return { ...base, type: String, maxLength: col.maxLength };
    case 'int':
      return { ...base, type: 'integer', minimum: col.min, maximum: col.max };
    case 'number':
      return { ...base, type: Number, minimum: col.min, maximum: col.max };
    case 'bool':
      return { ...base, type: Boolean };
    case 'enum':
      return { ...base, enum: [...(col.values ?? [])], type: String };
    case 'time':
      return { ...base, type: String, example: col.example ?? '09:00', pattern: '^\\d{2}:\\d{2}$' };
    case 'date':
      return { ...base, type: String, format: 'date' };
    case 'datetime':
      return { ...base, type: String, format: 'date-time' };
    case 'json':
      if (col.json === 'stringArray') return { ...base, type: [String] };
      if (col.json === 'numberArray') return { ...base, type: [Number] };
      return { ...base, type: 'object', additionalProperties: true };
  }
}

/** 응답 한 줄의 스키마. 모든 칸이 늘 있다 (없으면 null). */
export function responseClass(name: string, columns: ColumnDef[]): Ctor {
  const cls = named(name);
  for (const col of columns) ApiProperty(propertyOf(col, true))(cls.prototype, keyOf(col));
  return cls;
}

/** 등록·수정 본문 스키마. */
export function bodyClass(name: string, columns: ColumnDef[], mode: 'create' | 'update'): Ctor {
  const cls = named(name);
  for (const col of columns) {
    if (col.readOnly || (mode === 'update' && col.immutable)) continue;
    ApiProperty(propertyOf(col, mode === 'create' && Boolean(col.required)))(cls.prototype, keyOf(col));
  }
  return cls;
}

/** `{ items, pagination }` 스키마. */
export function listClass(name: string, item: Ctor): Ctor {
  const cls = named(name);
  ApiProperty({ type: [item] })(cls.prototype, 'items');
  ApiProperty({ type: PaginationDto })(cls.prototype, 'pagination');
  return cls;
}
