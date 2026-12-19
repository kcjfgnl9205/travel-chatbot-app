import Input from './Input.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Input',
  component: Input,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    type: { control: 'text' },
    label: { control: 'text' },
    placeholder: { control: 'text' },
    error: { control: 'text' },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Input },
    setup: () => ({ args }),
    template: '<Input v-bind="args" />',
  }),
} satisfies Meta<typeof Input>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { placeholder: 'Type here…' } }
export const WithLabel: Story = { args: { label: 'Email', placeholder: 'you@example.com' } }
export const WithError: Story = {
  args: { label: 'Email', modelValue: 'not-an-email', error: 'Enter a valid email' },
}
export const Large: Story = { args: { size: 'lg', placeholder: 'Large' } }
export const Small: Story = { args: { size: 'sm', placeholder: 'Small' } }
export const Disabled: Story = { args: { disabled: true, modelValue: 'Disabled' } }
