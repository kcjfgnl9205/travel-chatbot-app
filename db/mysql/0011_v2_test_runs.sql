-- =============================================================================
-- v2 발화 테스트 기록 (관리 화면 "발화 테스트"). DESIGN.md 17장.
--
-- 카카오 대화(v2_chat_sessions · v2_chat_messages)와 **따로 둔다.** 테스트 발화가
-- 대화 통계·클릭 집계·사용자 활동(users.message_count)에 섞이지 않게 하려는 것이다.
-- 테스트는 v2_outbound_links · v2_flight_searches 에도 남기지 않는다.
--
-- 한 세션 안의 앞 발화가 다음 발화의 "이전 대화" 가 된다 ("거기 근처 맛집" 시험용).
-- =============================================================================

create table if not exists v2_test_sessions (
    id             bigint       not null auto_increment,
    title          varchar(100) null,
    created_by     varchar(255) null,
    created_at     datetime(3)  not null default current_timestamp(3),
    last_active_at datetime(3)  not null default current_timestamp(3),
    primary key (id),
    key v2_test_sessions_active_idx (last_active_at)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_test_runs (
    id           bigint       not null auto_increment,
    session_id   bigint       not null,
    utterance    text         not null,
    intent       varchar(30)  null,
    parsed_query json         null,
    reply_text   text         not null,
    place_ids    json         null,
    trace        json         null,
    response     json         not null,
    analyze_ms   int          null,
    search_ms    int          null,
    total_ms     int          not null,
    error        text         null,
    created_by   varchar(255) null,
    created_at   datetime(3)  not null default current_timestamp(3),
    primary key (id),
    key v2_test_runs_session_idx (session_id, id),
    constraint v2_test_runs_session_fkey foreign key (session_id) references v2_test_sessions (id) on delete cascade
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;
