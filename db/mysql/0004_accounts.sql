-- =============================================================================
-- 0004 — 관리 화면 계정.
--
-- `users` 와 다르다. users 는 **카카오 사용자**(채널별 익명 키)이고, 이것은 관리
-- 화면에 로그인하는 **사람**이다. 둘을 섞으면 초기화(POST /admin/reset)가 users 를
-- 비울 때 관리자 계정도 같이 사라진다.
--
-- role: user(가입만 한 사람) | admin(관리 API 를 쓸 수 있는 사람).
--   가입하면 user 다. **admin 으로 올리는 API 는 없다** — DB 에서 직접 바꾼다:
--     update accounts set role = 'admin' where email = '...';
--   권한은 요청마다 이 행에서 읽으므로 바꾸면 다시 로그인하지 않아도 바로 먹는다.
--
-- email 은 앱이 소문자로 바꿔 넣는다. 콜레이션이 _bin 이라 대소문자를 가린다.
-- =============================================================================
create table if not exists accounts (
    id            char(36)     not null default (uuid()),
    email         varchar(255) not null,
    password_hash varchar(255) not null,
    role          varchar(16)  not null default 'user',
    created_at    datetime(3)  not null default current_timestamp(3),
    last_login_at datetime(3),
    primary key (id),
    unique key accounts_email_key (email),
    constraint accounts_role_check check (role in ('user', 'admin'))
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;
