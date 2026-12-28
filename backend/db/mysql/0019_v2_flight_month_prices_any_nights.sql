-- =============================================================================
-- 월별 예상가를 **박수와 상관없이** 그 달 왕복 최저가 하나로 받는다.
--
-- 0017 은 "그 달 왕복 3박 최저가" 만 받았다. 그러면 수집 쪽이 3박짜리만 골라 훑어야 하고,
-- 2박·4박이 훨씬 싼 달이어도 그 값을 버린다. 사용자에게 보여주는 건 "이 달에 대략 이
-- 정도부터" 라 박수를 묶을 이유가 없다.
--
-- 그래서 칸(UNIQUE)에서 박수를 뺀다. 노선 × 달 × 통화마다 한 행이다.
-- `nights` 칸은 남긴다 — 그 최저가가 몇 박 일정이었는지 **참고로** 적는다. 안 보내면 비운다.
--
-- ⚠️ 지금까지 들어온 행은 모두 3박이라 칸이 겹치지 않는다. 그래도 겹치는 행이 있으면
--    UNIQUE 를 만들 수 없으므로 싼 쪽(같으면 먼저 들어온 쪽) 하나만 남기고 지운다.
-- =============================================================================

delete a from v2_flight_month_prices a
  join v2_flight_month_prices b
    on b.origin_city = a.origin_city and b.dest_city = a.dest_city
   and b.depart_month = a.depart_month and b.currency = a.currency
   and (b.price_per_adult < a.price_per_adult or (b.price_per_adult = a.price_per_adult and b.id < a.id));

alter table v2_flight_month_prices
    drop index v2_flight_month_prices_slot_idx,
    add unique key v2_flight_month_prices_month_idx (origin_city, dest_city, depart_month, currency),
    modify nights tinyint null;
