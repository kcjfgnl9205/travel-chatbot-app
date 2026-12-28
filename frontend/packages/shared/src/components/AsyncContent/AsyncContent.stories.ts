import AsyncContent from './AsyncContent.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/AsyncContent',
  component: AsyncContent,
  tags: ['autodocs'],
  render: (args) => ({
    components: { AsyncContent },
    setup: () => ({ args }),
    template: '<AsyncContent v-bind="args"><p class="text-sm">불러온 내용</p></AsyncContent>',
  }),
} satisfies Meta<typeof AsyncContent>

export default meta
type Story = StoryObj<typeof meta>

export const Loaded: Story = {}
export const Loading: Story = { args: { loading: true } }
export const Failed: Story = { args: { error: new Error('권한이 없습니다.') } }
export const Empty: Story = { args: { empty: true } }
