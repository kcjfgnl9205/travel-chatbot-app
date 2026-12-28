import { ref } from 'vue'

import Switch from './Switch.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Switch',
  component: Switch,
  tags: ['autodocs'],
  argTypes: {
    label: { control: 'text' },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Switch },
    setup: () => {
      const on = ref(false)
      return { args, on }
    },
    template: '<Switch v-bind="args" v-model="on" />',
  }),
} satisfies Meta<typeof Switch>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { label: '알림 받기' } }
export const NoLabel: Story = { args: {} }
export const Disabled: Story = { args: { label: '비활성', disabled: true } }
