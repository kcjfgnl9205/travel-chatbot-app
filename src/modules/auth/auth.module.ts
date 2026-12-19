import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';

/**
 * 관리 화면 계정. `AccountsRepository` 는 DatabaseModule 이 @Global 로 내보낸다.
 * 토큰 검사는 [AdminTokenGuard](../../common/guards/admin-token.guard.ts) 가 한다.
 */
@Module({ controllers: [AuthController] })
export class AuthModule {}
