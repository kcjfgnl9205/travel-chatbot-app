import { ref } from 'vue'

import Checkbox from './Checkbox.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
  argTypes: {
    label: { control: 'text' },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Checkbox },
    setup: () => {
      const checked = ref(false)
      return { args, checked }
    },
    template: '<Checkbox v-bind="args" v-model="checked" />',
  }),
} satisfies Meta<typeof Checkbox>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { label: '약관에 동의합니다' } }
export const NoLabel: Story = { args: {} }
export const Disabled: Story = { args: { label: '비활성', disabled: true } }
