import { ref } from 'vue'

import Tabs from './Tabs.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const items = [
  { value: 'all', label: '전체' },
  { value: 'start', label: '시작하기' },
  { value: 'class', label: '반과 학생' },
  { value: 'report', label: '기록 보기' },
]

const meta = {
  title: 'shared/ui/Tabs',
  component: Tabs,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['sm', 'md'] },
    label: { control: 'text' },
  },
  // 고른 값이 남아야 눌러 볼 수 있다. 실제 화면에서는 주소나 상위 상태에 묶는다.
  render: (args) => ({
    components: { Tabs },
    setup() {
      const selected = ref(args.modelValue)
      return { args, selected }
    },
    template: `
      <Tabs v-bind="args" v-model="selected">
        <p class="mt-4 text-sm text-slate-600">고른 값: {{ selected }}</p>
      </Tabs>
    `,
  }),
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { modelValue: 'all', items, label: '분류' } }

/** 좁은 자리나 보조 영역에서는 한 단계 작게. */
export const Small: Story = { args: { modelValue: 'start', items, size: 'sm' } }

/** 고를 수 없는 항목은 흐리게 두고 누를 수 없게 한다. */
export const WithDisabled: Story = {
  args: {
    modelValue: 'all',
    items: [...items.slice(0, 2), { value: 'soon', label: '준비 중', disabled: true }],
  },
}
