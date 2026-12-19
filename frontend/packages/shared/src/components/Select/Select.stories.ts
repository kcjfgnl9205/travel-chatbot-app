import { ref } from 'vue'

import Select from './Select.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const options = [
  { label: '사과', value: 'apple' },
  { label: '바나나', value: 'banana' },
  { label: '체리', value: 'cherry' },
  { label: '두리안 (품절)', value: 'durian', disabled: true },
]

const meta = {
  title: 'shared/ui/Select',
  component: Select,
  tags: ['autodocs'],
  argTypes: {
    placeholder: { control: 'text' },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Select },
    setup: () => {
      const value = ref('')
      return { args, value }
    },
    template: '<Select v-bind="args" v-model="value" />',
  }),
} satisfies Meta<typeof Select>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { options, placeholder: '과일 선택' } }
export const Disabled: Story = { args: { options, disabled: true } }
