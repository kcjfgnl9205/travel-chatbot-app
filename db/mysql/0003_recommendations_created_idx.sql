-- =============================================================================
-- 0003 — 관리 화면의 기간 집계가 recommendations 를 created_at 으로 자른다.
--
-- 기존 인덱스는 (user_id, created_at) 뿐이라 기간만 거는 쿼리는 전체를 훑는다.
-- recommendation_items 는 이 테이블에서 recommendation_id 로 따라 내려가므로
-- (recommendation_items_rec_idx) 따로 인덱스가 필요 없다.
--
-- ⚠️ 0002 와 파일을 나눈 이유는 같다 — 파일 하나에 문장 하나.
-- =============================================================================
alter table recommendations
    add key recommendations_created_idx (created_at);
