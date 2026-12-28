-- =============================================================================
-- v2 장소에 썸네일을 단다. 카드에는 썸네일 + 이름 + 지역만 나간다.
--
-- image_url    카드 썸네일. https 만 (카카오가 http 를 막는다)
-- image_source 사진을 찾은 위키백과·커먼즈 문서. 저작자 표시의 유일한 단서다.
--              사람이 직접 넣은 사진이면 비어 있을 수 있다
-- name_en      영문 이름. 위키미디어 파일명은 거의 영문이라 이 칸이 사진 적중률을
--              가른다 (v1 집계: 있으면 96%, 없으면 27%). name_local 은 大阪城 처럼
--              현지 문자라 대신 쓸 수 없다
-- =============================================================================

alter table v2_places
    add column name_en varchar(200) null after name_local,
    add column image_url varchar(1000) null after address,
    add column image_source varchar(1000) null after image_url;
