import { Module } from '@nestjs/common';

import { UsersAdminController } from './users-admin.controller';

/** 관리 화면 "사용자 관리". `UsersRepository` 는 DatabaseModule 이 @Global 로 내보낸다. */
@Module({ controllers: [UsersAdminController] })
export class UsersAdminModule {}
