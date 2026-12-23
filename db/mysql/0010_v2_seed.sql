-- =============================================================================
-- v2 기본 데이터. 장소와 태그를 넣기 전에 있어야 하는 목록이다 (DESIGN.md 4장·5장).
--
-- 관리 화면에서 고치고 늘린다. 여기는 처음 한 번 채우는 값이고, 다시 돌아도
-- 이미 있는 행은 그대로 둔다 (insert ignore — 기본 키·고유 키가 겹치면 건너뛴다).
-- 태그 이름은 종류가 달라도 겹치지 않는다 (LLM 에는 이름만 보내므로).
-- =============================================================================

insert ignore into v2_categories (code, name, sort_order) values
    ('BEACH', '바다', 1), ('ATTRACTION', '관광지', 2), ('RESTAURANT', '맛집', 3),
    ('CAFE', '카페', 4), ('ACTIVITY', '액티비티', 5), ('STAY', '숙소', 6);

insert ignore into v2_tag_types (code, name) values
    ('COMPANION', '동행'), ('MOOD', '분위기'), ('THEME', '테마'),
    ('SEASON', '계절'), ('TIME', '시간대'), ('OCCASION', '목적'),
    ('WEATHER', '날씨'), ('FOOD', '음식'), ('INTENSITY', '활동강도');

insert ignore into v2_facilities (name) values
    ('수영장'), ('조식'), ('키즈룸'), ('스파'), ('주차'),
    ('반려동물'), ('유모차'), ('휠체어'), ('단체석');

insert ignore into v2_tags (type, name) values
    ('COMPANION', '연인'), ('COMPANION', '썸·소개팅'), ('COMPANION', '가족'),
    ('COMPANION', '아이'), ('COMPANION', '부모님'), ('COMPANION', '친구'),
    ('COMPANION', '남자끼리'), ('COMPANION', '여자끼리'), ('COMPANION', '혼자'),
    ('COMPANION', '단체'),
    ('MOOD', '로맨틱'), ('MOOD', '조용한'), ('MOOD', '활기찬'), ('MOOD', '감성적인'),
    ('MOOD', '힙한'), ('MOOD', '고급스러운'), ('MOOD', '아늑한'), ('MOOD', '레트로'),
    ('THEME', '오션뷰'), ('THEME', '야경'), ('THEME', '서핑'), ('THEME', '인생샷'),
    ('THEME', '드라이브'), ('THEME', '산책'), ('THEME', '전통시장'), ('THEME', '호캉스'),
    ('SEASON', '봄'), ('SEASON', '여름'), ('SEASON', '가을'), ('SEASON', '겨울'),
    ('TIME', '일출'), ('TIME', '브런치'), ('TIME', '노을'), ('TIME', '저녁'), ('TIME', '심야'),
    ('OCCASION', '기념일'), ('OCCASION', '프로포즈'), ('OCCASION', '생일'),
    ('OCCASION', '힐링'), ('OCCASION', '효도여행'), ('OCCASION', '워케이션'),
    ('WEATHER', '비 오는 날'), ('WEATHER', '더운 날'), ('WEATHER', '추운 날'),
    ('WEATHER', '눈 오는 날'),
    ('FOOD', '해산물'), ('FOOD', '고기'), ('FOOD', '면요리'), ('FOOD', '디저트'),
    ('FOOD', '해장'), ('FOOD', '안주'),
    ('INTENSITY', '가볍게'), ('INTENSITY', '적당히'), ('INTENSITY', '많이 걷는'),
    ('INTENSITY', '액티브');
