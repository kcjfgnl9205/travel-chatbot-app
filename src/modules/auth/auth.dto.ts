import { ApiProperty } from '@nestjs/swagger';

export class SignupBody {
  @ApiProperty({ example: 'admin@example.com', description: '소문자로 바꿔 저장한다' })
  email!: string;

  @ApiProperty({ example: 'correct horse battery', description: '8~200자', minLength: 8, maxLength: 200 })
  password!: string;
}

export class LoginBody extends SignupBody {}

export class AccountDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;

  @ApiProperty({
    enum: ['user', 'admin'],
    description: '관리 API 는 admin 만 쓴다. 가입하면 user 이고, admin 으로 올리는 건 DB 에서 한다',
  })
  role!: string;

  @ApiProperty() createdAt!: string;
  @ApiProperty({ nullable: true, type: String }) lastLoginAt!: string | null;
}

export class LoginDto {
  @ApiProperty({ description: '`Authorization: Bearer <이 값>` 으로 관리 API 를 부른다' })
  accessToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: string;

  @ApiProperty({ description: '남은 수명 (초)', example: 43200 })
  expiresIn!: number;

  @ApiProperty({ type: AccountDto, description: 'role 이 user 면 관리 API 는 403 이다' })
  account!: AccountDto;
}
