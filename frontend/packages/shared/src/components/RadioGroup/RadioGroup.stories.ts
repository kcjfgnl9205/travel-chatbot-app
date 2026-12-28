import { ref } from 'vue'

import Radio from './Radio.vue'
import RadioGroup from './RadioGroup.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/RadioGroup',
  component: RadioGroup,
  tags: ['autodocs'],
  argTypes: {
    orientation: { control: 'select', options: ['vertical', 'horizontal'] },
    disabled: { control: 'boolean' },
  },
  render: (args) => ({
    components: { RadioGroup, Radio },
    setup: () => {
      const plan = ref('free')
      return { args, plan }
    },
    template: `
      <RadioGroup v-bind="args" v-model="plan">
        <Radio value="free" label="Free" />
        <Radio value="pro" label="Pro" />
        <Radio value="team" label="Team" />
      </RadioGroup>
    `,
  }),
} satisfies Meta<typeof RadioGroup>

export default meta
type Story = StoryObj<typeof meta>

export const Vertical: Story = { args: { orientation: 'vertical' } }
export const Horizontal: Story = { args: { orientation: 'horizontal' } }
export const Disabled: Story = { args: { disabled: true } }
