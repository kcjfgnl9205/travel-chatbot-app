-- =============================================================================
-- v2 추천 서비스 테이블 27개. 설계는 docs/v2/DESIGN.md 가 기준이다.
--
-- v1 테이블과 같은 DB 에 두고 이름을 전부 v2_ 로 시작한다. v1 에서 쓰는 것은
-- users(카카오 사용자) 하나뿐이다 — user_id 는 char(36) 으로 users(id) 를 가리킨다.
--
-- 규칙은 0001 머리말과 같다: 시간은 UTC datetime(3), 콜레이션 utf8mb4_0900_bin,
-- 다시 돌려도 되게 if not exists. 순서는 외래키 순서다 (DESIGN.md 4장 "생성 순서").
-- =============================================================================

-- ---------------------------------------------------------------- 1. 기준 목록
create table if not exists v2_regions (
    id           int          not null auto_increment,
    parent_id    int          null,
    level        enum('COUNTRY', 'STATE', 'CITY', 'DISTRICT') not null,
    name         varchar(50)  not null,
    aliases      json         null,
    country_code char(2)      not null,
    timezone     varchar(40)  null,
    currency     char(3)      null,
    created_at   datetime(3)  not null default current_timestamp(3),
    primary key (id),
    key v2_regions_parent_idx (parent_id),
    key v2_regions_name_idx (name),
    constraint v2_regions_parent_fkey foreign key (parent_id) references v2_regions (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_categories (
    code       varchar(30) not null,
    name       varchar(30) not null,
    sort_order smallint    not null default 0,
    primary key (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_tag_types (
    code varchar(30) not null,
    name varchar(30) not null,
    primary key (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_facilities (
    id   int         not null auto_increment,
    name varchar(30) not null,
    primary key (id),
    unique key v2_facilities_name_key (name)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- ---------------------------------------------------------------- 2. 장소·태그
create table if not exists v2_places (
    id            bigint        not null auto_increment,
    region_id     int           not null,
    category      varchar(30)   not null,
    name          varchar(100)  not null,
    name_local    varchar(200)  null,
    description   text          null,
    address       varchar(255)  null,
    lat           decimal(10,7) not null,
    lng           decimal(10,7) not null,
    price_level   tinyint       null,
    stay_minutes  smallint      null default 60,
    indoor        boolean       null,
    popularity    float         not null default 0,
    details       json          null,
    source        varchar(30)   null,
    source_id     varchar(50)   null,
    is_active     boolean       not null default true,
    verify_status enum('VERIFIED', 'AUTO', 'REJECTED') not null default 'AUTO',
    verified_at   datetime(3)   null,
    created_at    datetime(3)   not null default current_timestamp(3),
    updated_at    datetime(3)   not null default current_timestamp(3) on update current_timestamp(3),
    primary key (id),
    unique key v2_places_source_key (source, source_id),
    key v2_places_filter_idx (region_id, category, is_active),
    key v2_places_geo_idx (category, lat),
    constraint v2_places_price_level_check check (price_level is null or price_level between 1 and 4),
    constraint v2_places_popularity_check check (popularity between 0 and 1),
    constraint v2_places_region_fkey foreign key (region_id) references v2_regions (id),
    constraint v2_places_category_fkey foreign key (category) references v2_categories (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_tags (
    id   int         not null auto_increment,
    type varchar(30) not null,
    name varchar(30) not null,
    primary key (id),
    unique key v2_tags_type_name_key (type, name),
    constraint v2_tags_type_fkey foreign key (type) references v2_tag_types (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- ---------------------------------------------------------------- 3. 장소에 붙는 것
create table if not exists v2_place_fill_logs (
    region_id     int          not null,
    category      varchar(30)  not null,
    condition_key varchar(200) not null default '',
    status        enum('RUNNING', 'DONE', 'FAILED') not null,
    found_count   smallint     not null default 0,
    saved_count   smallint     not null default 0,
    searched_at   datetime(3)  not null,
    primary key (region_id, category, condition_key),
    constraint v2_place_fill_logs_region_fkey foreign key (region_id) references v2_regions (id),
    constraint v2_place_fill_logs_category_fkey foreign key (category) references v2_categories (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_stay_details (
    place_id      bigint  not null,
    stay_type     enum('HOTEL', 'RESORT', 'PENSION', 'GUESTHOUSE', 'HANOK') not null,
    star_rating   tinyint null,
    checkin_time  time    null,
    checkout_time time    null,
    min_price     int     null,
    primary key (place_id),
    constraint v2_stay_details_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_room_types (
    id         bigint       not null auto_increment,
    place_id   bigint       not null,
    name       varchar(100) not null,
    max_guests tinyint      null,
    bed_type   varchar(30)  null,
    view_type  varchar(30)  null,
    base_price int          null,
    primary key (id),
    key v2_room_types_place_idx (place_id),
    constraint v2_room_types_place_fkey foreign key (place_id) references v2_stay_details (place_id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_attraction_details (
    place_id        bigint       not null,
    attraction_type enum('NATURE', 'HISTORY', 'MUSEUM', 'THEMEPARK', 'VIEWPOINT', 'ETC') not null,
    admission_fee   int          null,
    need_booking    boolean      null,
    best_time       varchar(30)  null,
    official_url    varchar(500) null,
    primary key (place_id),
    constraint v2_attraction_details_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- 요일마다 한 행. 둘 다 null 이면 휴무, 00:00~24:00 은 24시간, 행이 없으면 모름.
create table if not exists v2_place_hours (
    place_id    bigint      not null,
    day_of_week tinyint     not null,
    open_time   time        null,
    close_time  time        null,
    updated_at  datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
    primary key (place_id, day_of_week),
    constraint v2_place_hours_day_check check (day_of_week between 0 and 6),
    constraint v2_place_hours_pair_check check ((open_time is null) = (close_time is null)),
    constraint v2_place_hours_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_place_tags (
    place_id   bigint      not null,
    tag_id     int         not null,
    score      float       not null default 1,
    source     enum('LLM', 'MANUAL', 'API') not null default 'LLM',
    updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
    primary key (place_id, tag_id),
    key v2_place_tags_tag_idx (tag_id),
    constraint v2_place_tags_score_check check (score between 0 and 1),
    constraint v2_place_tags_place_fkey foreign key (place_id) references v2_places (id),
    constraint v2_place_tags_tag_fkey foreign key (tag_id) references v2_tags (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_region_tags (
    region_id  int         not null,
    tag_id     int         not null,
    score      float       not null default 1,
    source     enum('LLM', 'MANUAL', 'API') not null default 'LLM',
    updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
    primary key (region_id, tag_id),
    key v2_region_tags_tag_idx (tag_id),
    constraint v2_region_tags_score_check check (score between 0 and 1),
    constraint v2_region_tags_region_fkey foreign key (region_id) references v2_regions (id),
    constraint v2_region_tags_tag_fkey foreign key (tag_id) references v2_tags (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_place_facilities (
    place_id    bigint      not null,
    facility_id int         not null,
    status      enum('YES', 'NO', 'UNKNOWN') not null default 'UNKNOWN',
    source      enum('MANUAL', 'API') not null,
    updated_at  datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
    primary key (place_id, facility_id),
    key v2_place_facilities_facility_idx (facility_id, status),
    constraint v2_place_facilities_place_fkey foreign key (place_id) references v2_places (id),
    constraint v2_place_facilities_facility_fkey foreign key (facility_id) references v2_facilities (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_place_embeddings (
    place_id   bigint      not null,
    model      varchar(50) not null,
    source_txt text        not null,
    embedding  blob        not null,
    created_at datetime(3) not null default current_timestamp(3),
    primary key (place_id, model),
    constraint v2_place_embeddings_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- ---------------------------------------------------------------- 4. 코스·대화
create table if not exists v2_courses (
    id           bigint       not null auto_increment,
    user_id      char(36)     null,
    region_id    int          not null,
    title        varchar(200) not null,
    user_query   text         null,
    parsed_query json         null,
    days         tinyint      not null default 1,
    created_at   datetime(3)  not null default current_timestamp(3),
    primary key (id),
    key v2_courses_user_idx (user_id, created_at),
    constraint v2_courses_user_fkey foreign key (user_id) references users (id) on delete set null,
    constraint v2_courses_region_fkey foreign key (region_id) references v2_regions (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_course_items (
    id         bigint       not null auto_increment,
    course_id  bigint       not null,
    place_id   bigint       not null,
    day_no     tinyint      not null,
    seq        tinyint      not null,
    start_time time         null,
    reason     varchar(500) null,
    primary key (id),
    unique key v2_course_items_order_key (course_id, day_no, seq),
    key v2_course_items_place_idx (place_id),
    constraint v2_course_items_course_fkey foreign key (course_id) references v2_courses (id) on delete cascade,
    constraint v2_course_items_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_chat_sessions (
    id             bigint      not null auto_increment,
    user_id        char(36)    null,
    created_at     datetime(3) not null default current_timestamp(3),
    last_active_at datetime(3) not null default current_timestamp(3),
    primary key (id),
    key v2_chat_sessions_user_idx (user_id, last_active_at),
    constraint v2_chat_sessions_user_fkey foreign key (user_id) references users (id) on delete set null
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_chat_messages (
    id              bigint      not null auto_increment,
    session_id      bigint      not null,
    role            enum('USER', 'ASSISTANT') not null,
    content         text        not null,
    rewritten_query text        null,
    parsed_query    json        null,
    place_ids       json        null,
    created_at      datetime(3) not null default current_timestamp(3),
    primary key (id),
    key v2_chat_messages_session_idx (session_id, id),
    constraint v2_chat_messages_session_fkey
        foreign key (session_id) references v2_chat_sessions (id) on delete cascade
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- ---------------------------------------------------------------- 5. 항공권
create table if not exists v2_flight_cities (
    code           char(3)     not null,
    name           varchar(50) not null,
    aliases        json        null,
    region_id      int         null,
    provider_codes json        null,
    primary key (code),
    constraint v2_flight_cities_region_fkey foreign key (region_id) references v2_regions (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_flight_airports (
    code           char(3)     not null,
    city_code      char(3)     not null,
    name           varchar(50) not null,
    aliases        json        null,
    provider_codes json        null,
    primary key (code),
    key v2_flight_airports_city_idx (city_code),
    constraint v2_flight_airports_city_fkey foreign key (city_code) references v2_flight_cities (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_flight_prices (
    id              bigint        not null auto_increment,
    origin_city     char(3)       not null,
    dest_city       char(3)       not null,
    origin_airport  char(3)       not null,
    dest_airport    char(3)       not null,
    depart_date     date          not null,
    return_date     date          null,
    return_key      date as (coalesce(return_date, '9999-12-31')) stored not null,
    price_per_adult decimal(12,2) not null,
    currency        char(3)       not null default 'KRW',
    provider        varchar(30)   not null,
    fetched_date    date          not null,
    fetched_at      datetime(3)   not null,
    expires_at      datetime(3)   not null,
    primary key (id),
    unique key v2_flight_prices_daily_key (provider, origin_airport, dest_airport, depart_date,
                                           return_key, currency, fetched_date),
    key v2_flight_prices_lookup_idx (origin_city, dest_city, depart_date, return_key, fetched_date),
    key v2_flight_prices_cleanup_idx (fetched_date),
    constraint v2_flight_prices_origin_city_fkey foreign key (origin_city) references v2_flight_cities (code),
    constraint v2_flight_prices_dest_city_fkey foreign key (dest_city) references v2_flight_cities (code),
    constraint v2_flight_prices_origin_airport_fkey foreign key (origin_airport) references v2_flight_airports (code),
    constraint v2_flight_prices_dest_airport_fkey foreign key (dest_airport) references v2_flight_airports (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_flight_searches (
    id             bigint        not null auto_increment,
    user_id        char(36)      null,
    user_query     text          null,
    origin_city    char(3)       not null,
    dest_city      char(3)       not null,
    origin_airport char(3)       null,
    dest_airport   char(3)       null,
    depart_date    date          not null,
    return_date    date          null,
    adults         tinyint       not null default 1,
    children       tinyint       not null default 0,
    infants        tinyint       not null default 0,
    price_id       bigint        null,
    shown_price    decimal(12,2) null,
    shown_currency char(3)       null,
    created_at     datetime(3)   not null default current_timestamp(3),
    primary key (id),
    key v2_flight_searches_user_idx (user_id, created_at),
    constraint v2_flight_searches_user_fkey foreign key (user_id) references users (id) on delete set null,
    constraint v2_flight_searches_origin_city_fkey foreign key (origin_city) references v2_flight_cities (code),
    constraint v2_flight_searches_dest_city_fkey foreign key (dest_city) references v2_flight_cities (code),
    constraint v2_flight_searches_origin_airport_fkey foreign key (origin_airport) references v2_flight_airports (code),
    constraint v2_flight_searches_dest_airport_fkey foreign key (dest_airport) references v2_flight_airports (code),
    constraint v2_flight_searches_price_fkey foreign key (price_id) references v2_flight_prices (id) on delete set null
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_flight_batch_routes (
    id           int         not null auto_increment,
    origin_city  char(3)     not null,
    dest_city    char(3)     not null,
    months_ahead tinyint     not null default 3,
    priority     smallint    not null default 0,
    is_active    boolean     not null default true,
    last_run_at  datetime(3) null,
    last_status  enum('SUCCESS', 'EMPTY', 'FAILED') null,
    primary key (id),
    unique key v2_flight_batch_routes_route_key (origin_city, dest_city),
    constraint v2_flight_batch_routes_origin_fkey foreign key (origin_city) references v2_flight_cities (code),
    constraint v2_flight_batch_routes_dest_fkey foreign key (dest_city) references v2_flight_cities (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- ---------------------------------------------------------------- 6. 제휴 링크·클릭
create table if not exists v2_place_links (
    id         bigint        not null auto_increment,
    place_id   bigint        not null,
    merchant   varchar(32)   not null,
    url        varchar(1000) not null,
    is_active  boolean       not null default true,
    checked_at datetime(3)   null,
    created_at datetime(3)   not null default current_timestamp(3),
    updated_at datetime(3)   not null default current_timestamp(3) on update current_timestamp(3),
    primary key (id),
    unique key v2_place_links_place_merchant_key (place_id, merchant),
    constraint v2_place_links_place_fkey foreign key (place_id) references v2_places (id)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

create table if not exists v2_affiliate_links (
    id              bigint        not null auto_increment,
    partner         varchar(32)   not null default 'adpick',
    merchant        varchar(64)   null,
    source_url      text          not null,
    source_url_hash binary(32)    generated always as (unhex(sha2(source_url, 256))) stored,
    affiliate_url   text          null,
    p_data          varchar(255)  null,
    merchant_name   varchar(255)  null,
    commission_per  decimal(5,2)  null,
    status          varchar(16)   not null default 'pending',
    error           text          null,
    raw_response    json          null,
    converted_at    datetime(3)   null,
    expires_at      datetime(3)   null,
    created_at      datetime(3)   not null default current_timestamp(3),
    updated_at      datetime(3)   not null default current_timestamp(3) on update current_timestamp(3),
    primary key (id),
    unique key v2_affiliate_links_partner_source_key (partner, source_url_hash),
    key v2_affiliate_links_status_idx (status, expires_at),
    key v2_affiliate_links_p_data_idx (p_data)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- 응답에 넣은 링크 한 줄 = 1행. 노출과 클릭이 같은 행이다.
-- place_id·flight_search_id 외래키에 on delete 동작을 걸지 않은 것은 일부러다 —
-- MySQL 은 동작이 걸린 컬럼을 check 에 쓸 수 없다.
create table if not exists v2_outbound_links (
    id                bigint      not null auto_increment,
    click_id          varchar(64) not null,
    user_id           char(36)    null,
    message_id        bigint      null,
    kind              enum('BOOKING', 'FLIGHT', 'MAP', 'OFFICIAL') not null,
    place_id          bigint      null,
    flight_search_id  bigint      null,
    merchant          varchar(32) null,
    position          tinyint     not null default 0,
    source_url        text        not null,
    identity_url      text        null,
    target_url        text        null,
    affiliate_link_id bigint      null,
    click_count       int         not null default 0,
    first_clicked_at  datetime(3) null,
    last_clicked_at   datetime(3) null,
    created_at        datetime(3) not null default current_timestamp(3),
    primary key (id),
    unique key v2_outbound_links_click_key (click_id),
    key v2_outbound_links_message_idx (message_id),
    key v2_outbound_links_place_idx (place_id, created_at),
    key v2_outbound_links_flight_idx (flight_search_id),
    key v2_outbound_links_kind_idx (kind, created_at),
    constraint v2_outbound_links_target_check check (
        (kind = 'FLIGHT' and flight_search_id is not null and place_id is null) or
        (kind <> 'FLIGHT' and place_id is not null and flight_search_id is null)
    ),
    constraint v2_outbound_links_user_fkey foreign key (user_id) references users (id) on delete set null,
    constraint v2_outbound_links_message_fkey
        foreign key (message_id) references v2_chat_messages (id) on delete set null,
    constraint v2_outbound_links_place_fkey foreign key (place_id) references v2_places (id),
    constraint v2_outbound_links_flight_fkey foreign key (flight_search_id) references v2_flight_searches (id),
    constraint v2_outbound_links_affiliate_fkey
        foreign key (affiliate_link_id) references v2_affiliate_links (id) on delete set null
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;
