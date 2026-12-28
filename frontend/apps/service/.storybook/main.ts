import type { StorybookConfig } from '@storybook/vue3-vite'

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(js|jsx|ts|tsx)',
    '../../../packages/shared/src/**/*.stories.@(js|jsx|ts|tsx)',
  ],
  framework: {
    name: '@storybook/vue3-vite',
    options: {},
  },
}

export default config
