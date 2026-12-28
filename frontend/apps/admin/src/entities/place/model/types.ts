import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

/** 지역 — 나라·도시·세부 지역·랜드마크를 한 표로 관리한다 */
export type Place = Schemas['AdminPlaceDto']
export type PlaceKind = Place['kind']
export type UpdatePlaceBody = Schemas['UpdatePlaceBody']

/** q·country·kind·dictionary 필터, page(1부터)/pageSize */
export type PlacesQuery = NonNullable<paths['/api/v1/admin/places']['get']['parameters']['query']>
