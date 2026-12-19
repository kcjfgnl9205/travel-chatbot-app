import { ref } from 'vue'

import Textarea from './Textarea.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Textarea',
  component: Textarea,
  tags: ['autodocs'],
  argTypes: {
    label: { control: 'text' },
    placeholder: { control: 'text' },
    error: { control: 'text' },
    rows: { control: 'number' },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Textarea },
    setup: () => {
      const value = ref('')
      return { args, value }
    },
    template: '<Textarea v-bind="args" v-model="value" />',
  }),
} satisfies Meta<typeof Textarea>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { placeholder: '내용을 입력하세요' } }
export const WithLabel: Story = { args: { label: '소개', placeholder: '자기소개' } }
export const WithError: Story = { args: { label: '소개', error: '필수 항목입니다' } }
export const Disabled: Story = { args: { disabled: true, placeholder: '비활성' } }
