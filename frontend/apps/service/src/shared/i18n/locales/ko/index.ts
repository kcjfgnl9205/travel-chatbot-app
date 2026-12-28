import common from './common.json'
import footer from './footer.json'
import nav from './nav.json'

// 도메인별 메시지 파일을 하나의 로케일 객체로 합칩니다. 파일명이 곧 최상위 네임스페이스가
// 됩니다 (예: `nav.json` → `t('nav.home')`). 새 도메인 파일을 추가하면 여기에 한 줄 등록하세요.
// 이 `ko` 객체가 타입 안전 키의 스키마 기준입니다 (`../../i18n.d.ts` 참고).
export default { common, footer, nav }
