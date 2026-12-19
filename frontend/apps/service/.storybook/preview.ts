import { setup } from '@storybook/vue3-vite'

import { i18n } from '../src/shared/i18n'

import type { Preview } from '@storybook/vue3-vite'

import '../src/app/styles/main.css'

// Make the i18n plugin available to every story (components using `useI18n()`).
setup((app) => {
  app.use(i18n)
})

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
}

export default preview
