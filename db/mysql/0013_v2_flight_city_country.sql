-- =============================================================================
-- 항공 도시에 나라를 단다. **국내선 판정에만 쓴다.**
--
-- v1 은 노선이 국내선이면 서울 쪽 공항을 인천(ICN)에서 김포(GMP)로 바꿨다
-- (`src/modules/flight/airports.ts`). 국내선은 거의 전부 김포에서 뜨는데 사전이
-- 서울의 대표 공항을 인천으로 들고 있어서, "제주 항공권" 이 ICN → CJU 로 나가
-- 편수가 몇 배인 김포 노선을 통째로 못 보여준 적이 있다.
--
-- v2 는 그 판정을 할 근거가 테이블에 없었다. `v2_regions` 를 타고 가면 알 수 있지만
-- `v2_flight_cities.region_id` 는 대부분 비어 있고, 지역을 지우면 항공 노선이 같이
-- 흔들린다. 항공 도시에 딸린 사실이므로 여기 둔다.
--
-- ⚠️ **NULL 은 "모름" 이고, 모르면 해외로 친다.** v1 과 같은 기본값이다. 국내인 줄
--    몰라 인천으로 나가면 "노선이 적다" 지만, 해외인데 김포로 나가면 도쿄·오사카
--    말고는 아예 노선이 없는 공항으로 검색이 나간다.
--
-- 값은 v1 `city-table.ts` 의 `country` 를 그대로 옮겼다 (ISO 3166-1 alpha-2).
-- =============================================================================

alter table v2_flight_cities
    add column country_code char(2) null after name;

update v2_flight_cities set country_code = 'AE' where code in (
    'AUH', 'DXB');

update v2_flight_cities set country_code = 'AR' where code in (
    'BUE');

update v2_flight_cities set country_code = 'AT' where code in (
    'INN', 'SZG', 'VIE');

update v2_flight_cities set country_code = 'AU' where code in (
    'ADL', 'BNE', 'CNS', 'MEL', 'OOL', 'PER', 'SYD');

update v2_flight_cities set country_code = 'BE' where code in (
    'BRU');

update v2_flight_cities set country_code = 'BR' where code in (
    'GIG', 'SAO');

update v2_flight_cities set country_code = 'CA' where code in (
    'YOW', 'YQB', 'YUL', 'YVR', 'YYC', 'YYZ');

update v2_flight_cities set country_code = 'CH' where code in (
    'GVA', 'ZRH');

update v2_flight_cities set country_code = 'CL' where code in (
    'SCL');

update v2_flight_cities set country_code = 'CN' where code in (
    'BJS', 'CAN', 'CKG', 'CTU', 'HGH', 'HRB', 'NKG', 'SHA', 'SZX', 'TAO', 'XIY');

update v2_flight_cities set country_code = 'CZ' where code in (
    'PRG');

update v2_flight_cities set country_code = 'DE' where code in (
    'BER', 'CGN', 'DRS', 'FRA', 'HAM', 'MUC');

update v2_flight_cities set country_code = 'DK' where code in (
    'CPH');

update v2_flight_cities set country_code = 'EE' where code in (
    'TLL');

update v2_flight_cities set country_code = 'EG' where code in (
    'CAI');

update v2_flight_cities set country_code = 'ES' where code in (
    'BCN', 'GRX', 'MAD', 'SVQ', 'VLC');

update v2_flight_cities set country_code = 'FI' where code in (
    'HEL');

update v2_flight_cities set country_code = 'FR' where code in (
    'BOD', 'LYS', 'MRS', 'NCE', 'PAR', 'SXB');

update v2_flight_cities set country_code = 'GB' where code in (
    'EDI', 'LON', 'MAN');

update v2_flight_cities set country_code = 'GR' where code in (
    'ATH', 'JMK', 'JTR');

update v2_flight_cities set country_code = 'HK' where code in (
    'HKG');

update v2_flight_cities set country_code = 'HR' where code in (
    'DBV', 'ZAG');

update v2_flight_cities set country_code = 'HU' where code in (
    'BUD');

update v2_flight_cities set country_code = 'ID' where code in (
    'DPS', 'JKT', 'LOP', 'YIA');

update v2_flight_cities set country_code = 'IE' where code in (
    'DUB');

update v2_flight_cities set country_code = 'IL' where code in (
    'TLV');

update v2_flight_cities set country_code = 'IN' where code in (
    'BOM', 'DEL');

update v2_flight_cities set country_code = 'IS' where code in (
    'KEF');

update v2_flight_cities set country_code = 'IT' where code in (
    'BLQ', 'CTA', 'FLR', 'MIL', 'NAP', 'PSA', 'ROM', 'VCE', 'VRN');

update v2_flight_cities set country_code = 'JP' where code in (
    'AOJ', 'CTS', 'FSZ', 'FUK', 'HIJ', 'HKD', 'ISG', 'KKJ', 'KMJ', 'KMQ', 'KOJ', 'MMY',
    'MYJ', 'NGO', 'NGS', 'OIT', 'OKA', 'OSA', 'SDJ', 'TAK', 'TYO', 'UKB');

update v2_flight_cities set country_code = 'KH' where code in (
    'PNH', 'SAI');

update v2_flight_cities set country_code = 'KR' where code in (
    'CJU', 'KPO', 'KWJ', 'PUS', 'RSU', 'SEL', 'TAE', 'USN');

update v2_flight_cities set country_code = 'LA' where code in (
    'LPQ', 'VTE');

update v2_flight_cities set country_code = 'LK' where code in (
    'CMB');

update v2_flight_cities set country_code = 'LU' where code in (
    'LUX');

update v2_flight_cities set country_code = 'MA' where code in (
    'RAK');

update v2_flight_cities set country_code = 'MM' where code in (
    'RGN');

update v2_flight_cities set country_code = 'MN' where code in (
    'UBN');

update v2_flight_cities set country_code = 'MO' where code in (
    'MFM');

update v2_flight_cities set country_code = 'MT' where code in (
    'MLA');

update v2_flight_cities set country_code = 'MV' where code in (
    'MLE');

update v2_flight_cities set country_code = 'MX' where code in (
    'CUN', 'MEX');

update v2_flight_cities set country_code = 'MY' where code in (
    'BKI', 'JHB', 'KUL', 'LGK', 'PEN');

update v2_flight_cities set country_code = 'NL' where code in (
    'AMS');

update v2_flight_cities set country_code = 'NO' where code in (
    'OSL');

update v2_flight_cities set country_code = 'NP' where code in (
    'KTM');

update v2_flight_cities set country_code = 'NZ' where code in (
    'AKL', 'CHC', 'WLG', 'ZQN');

update v2_flight_cities set country_code = 'PE' where code in (
    'CUZ', 'LIM');

update v2_flight_cities set country_code = 'PH' where code in (
    'CEB', 'CRK', 'MNL', 'MPH', 'PPS', 'TAG');

update v2_flight_cities set country_code = 'PL' where code in (
    'KRK', 'WAW');

update v2_flight_cities set country_code = 'PT' where code in (
    'LIS', 'OPO');

update v2_flight_cities set country_code = 'QA' where code in (
    'DOH');

update v2_flight_cities set country_code = 'RU' where code in (
    'MOW', 'VVO');

update v2_flight_cities set country_code = 'SE' where code in (
    'ARN');

update v2_flight_cities set country_code = 'SG' where code in (
    'SIN');

update v2_flight_cities set country_code = 'TH' where code in (
    'BKK', 'CNX', 'HHQ', 'HKT', 'KBV', 'USM', 'UTP');

update v2_flight_cities set country_code = 'TR' where code in (
    'IST');

update v2_flight_cities set country_code = 'TW' where code in (
    'HUN', 'KHH', 'RMQ', 'TNN', 'TPE');

update v2_flight_cities set country_code = 'US' where code in (
    'ANC', 'ATL', 'AUS', 'BOS', 'CHI', 'DEN', 'DFW', 'GUM', 'HNL', 'IAH', 'LAS', 'LAX',
    'MCO', 'MIA', 'MSY', 'NYC', 'PDX', 'PHL', 'SAN', 'SEA', 'SFO', 'SPN', 'WAS');

update v2_flight_cities set country_code = 'VN' where code in (
    'CXR', 'DAD', 'DLI', 'HAN', 'PQC', 'SGN');
