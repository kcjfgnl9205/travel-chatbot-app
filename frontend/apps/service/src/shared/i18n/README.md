# i18n (다국어)

`vue-i18n` v11 기반 국제화 설정입니다. 결정 배경은 [ADR 0011](../../../../docs/adr/0011-use-vue-i18n-for-internationalization.md) 참고.

## 구성

```
shared/i18n/
  index.ts              # i18n 인스턴스 + SUPPORTED_LOCALES / setLocale / detectLocale
  i18n.d.ts             # 타입 안전 메시지 키 (DefineLocaleMessage 모듈 보강)
  locales/
    ko/                 # 한국어 — 메시지 스키마의 기준(SSOT)
      index.ts          #   도메인 파일을 합쳐 노출
      common.json       #   공통 문자열 (여러 도메인에서 공유)
      nav.json          #   헤더 네비게이션 (widgets/site-header)
      footer.json       #   푸터 (widgets/site-footer)
    en/                 # 영어 — ko/ 와 같은 구조 유지
      index.ts
      common.json
      nav.json
      footer.json
```

- **언어별 폴더 + 도메인별 파일**: 각 언어는 폴더 하나, 그 안에 도메인별 JSON을 둡니다.
  **파일명이 곧 최상위 네임스페이스**입니다. 공통 문자열은 `common.json`(`t('common.language')`),
  헤더/푸터 문구는 `nav.json`(`t('nav.home')`)·`footer.json`(`t('footer.rights')`)에 있고,
  도메인이 늘면 같은 방식으로 파일을 추가합니다.
- **배럴(`index.ts`)**: 도메인 파일들을 하나의 로케일 객체로 합칩니다. `ko/index.ts`가
  타입 스키마의 기준입니다.
- **모드**: Composition API (`legacy: false`) — `useI18n()`을 `<script setup>`에서 사용.
- **기본 로케일**: `ko`, **폴백**: `en`. 초기값: `localStorage('locale')` →
  `navigator.language` → `DEFAULT_LOCALE`.
- 인스턴스 등록은 [`app/providers`](../../../app/providers/index.ts)에서 `app.use(i18n)`로 합니다.

## 컴포넌트에서 쓰기

```vue
<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n() // t('common.language') — 키는 타입 체크 + 자동완성됩니다.
</script>

<template>
  <h1>{{ t('common.appName') }}</h1>
</template>
```

언어 전환 UI는 공용 `Select`로 구성합니다 (`App.vue` 참고):

```vue
<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { LOCALE_LABELS, SUPPORTED_LOCALES, setLocale, type Locale } from '@/shared/i18n'
import { Select } from '@/shared/ui'

const { locale } = useI18n({ useScope: 'global' })
const localeOptions = SUPPORTED_LOCALES.map((code) => ({ label: LOCALE_LABELS[code], value: code }))
</script>

<template>
  <Select
    :model-value="locale"
    :options="localeOptions"
    @update:model-value="(v) => setLocale(v as Locale)"
  />
</template>
```

프로그래밍 방식으로 바꾸려면:

```ts
import { setLocale } from '@/shared/i18n'

setLocale('en') // 활성 로케일 변경 + localStorage 저장 + <html lang> 갱신
```

## 번역 추가하기

- **기존 도메인에 키 추가**: 해당 `locales/<code>/<domain>.json`에 키를 추가합니다.
  **`ko/`가 타입 스키마 기준**이므로 `ko`에 먼저 추가해야 `t()`에서 키가 인식됩니다. 같은 키를
  다른 모든 로케일에도 추가하세요 (빠진 키는 폴백으로 채워지지만 구조는 동기화 유지).
- **새 도메인 파일 추가**: 각 언어 폴더에 `<domain>.json`을 만들고, 각 `index.ts`의
  `export default { … }`에 한 줄 등록합니다. 키는 `t('<domain>.<key>')`로 접근합니다.
  예) `pricing.json`을 추가하면 `export default { common, footer, nav, pricing }` → `t('pricing.title')`.

## 언어 추가하기

1. `locales/<code>/` 폴더를 만들고 `ko/`의 모든 도메인 파일 + `index.ts`를 같은 구조로 채웁니다.
2. `index.ts`(루트)에서 해당 배럴을 import하고 `messages`, `SUPPORTED_LOCALES`,
   `LOCALE_LABELS`에 코드를 추가합니다.

언어 전환 `Select`는 `SUPPORTED_LOCALES`로 옵션을 만들므로 자동으로 새 언어가 나타납니다.

## 테스트 / Storybook

- **유닛 테스트**: i18n 플러그인을 주입해 마운트합니다.
  ```ts
  import { i18n } from '@/shared/i18n'
  mount(MyComponent, { global: { plugins: [i18n] } })
  ```
- **Storybook**: `.storybook/preview.ts`의 `setup()`에서 전역 설치되어 있어 별도 설정이
  필요 없습니다.
