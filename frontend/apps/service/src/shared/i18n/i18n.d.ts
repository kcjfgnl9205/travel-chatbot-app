// Augments vue-i18n so `t()` / `useI18n()` get autocomplete and type-checking
// for message keys. The `ko` locale barrel is the canonical schema; every other
// locale must mirror its shape.
import 'vue-i18n'

import type ko from './locales/ko'

type MessageSchema = typeof ko

declare module 'vue-i18n' {
  // Interface merging is the only way to augment vue-i18n's schema; the empty
  // body just inherits every key from `MessageSchema`.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  export interface DefineLocaleMessage extends MessageSchema {}
}
