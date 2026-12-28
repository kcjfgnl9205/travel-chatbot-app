import { ref } from 'vue'

import Pagination from './Pagination.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Pagination',
  component: Pagination,
  tags: ['autodocs'],
  argTypes: {
    page: { control: { type: 'number', min: 1 } },
    totalPages: { control: { type: 'number', min: 1 } },
    siblingCount: { control: { type: 'number', min: 0 } },
    size: { control: 'select', options: ['sm', 'md'] },
    disabled: { control: 'boolean' },
  },
  // 실제 화면에서는 usePaginationQuery 가 주소와 맞물려 page 를 준다. 스토리에서는
  // 라우터 없이 보여 주려고 ref 하나로 대신한다.
  render: (args) => ({
    components: { Pagination },
    setup() {
      const page = ref(args.page)
      return { args, page }
    },
    template: `<Pagination v-bind="args" v-model:page="page" />`,
  }),
} satisfies Meta<typeof Pagination>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { page: 5, totalPages: 10 } }

/** 접지 않아도 다 들어가는 길이(siblingCount 1 → 7쪽)에서는 생략 기호가 없다. */
export const Short: Story = { args: { page: 2, totalPages: 7 } }

/** 끝에 서면 그쪽 화살표가 꺼진다. */
export const FirstPage: Story = { args: { page: 1, totalPages: 20 } }
export const LastPage: Story = { args: { page: 20, totalPages: 20 } }

/** 양옆을 더 펼쳐 둔다. */
export const WiderSiblings: Story = { args: { page: 10, totalPages: 30, siblingCount: 2 } }

export const Small: Story = { args: { page: 5, totalPages: 10, size: 'sm' } }

/** 목록을 불러오는 동안처럼 잠시 못 누르게 할 때. */
export const Disabled: Story = { args: { page: 5, totalPages: 10, disabled: true } }
