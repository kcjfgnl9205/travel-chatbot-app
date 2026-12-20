import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

/** 챗봇에 말을 건 사용자. 카카오 키는 오지 않고 우리 DB 의 id 로만 가리킨다 */
export type AdminUser = Schemas['AdminUserDto']
export type AdminUserDetail = Schemas['AdminUserDetailDto']

/** q(id 앞부분)·sort, page(1부터)/pageSize */
export type UsersQuery = NonNullable<paths['/api/v1/admin/users']['get']['parameters']['query']>
export type UserSort = NonNullable<UsersQuery['sort']>
