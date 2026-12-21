-- =============================================================================
-- 0008 — 관리 화면에서 고친 봇 문구.
--
-- 기본 문구는 코드(src/modules/bot-messages/catalog.ts)에 있고, **고친 것만** 여기 있다.
-- 행을 지우면 그 문구는 기본 문구로 돌아간다.
--
-- message_key 는 catalog.ts 의 key 다('search.started' 등). 목록에서 빠진 키의 행은
-- 서버가 읽을 때 무시한다.
--
-- 초기화(POST /admin/reset)는 이 테이블을 비우지 않는다 — 사람이 쓴 문구다.
-- =============================================================================
create table if not exists bot_messages (
    message_key varchar(64)  not null,
    text        text         not null,
    updated_by  varchar(255),
    updated_at  datetime(3)  not null default current_timestamp(3),
    primary key (message_key)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;
