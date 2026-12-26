import type { Meta, StoryObj } from '@storybook/react-vite'
import { systemError, systemLoading, systemNearlyFullHandler, systemUnread } from '../src/mocks/handlers'
import { AppAt } from './app-at'

const meta = {
  title: 'Screens/System',
  render: () => <AppAt route="/system" />,
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Ready: Story = {}
export const NearlyFull: Story = { beforeEach: ({ msw }) => msw.use(systemNearlyFullHandler) }
export const UnreadDisk: Story = { beforeEach: ({ msw }) => msw.use(systemUnread) }
export const Loading: Story = { beforeEach: ({ msw }) => msw.use(systemLoading) }
export const ServerError: Story = { beforeEach: ({ msw }) => msw.use(systemError) }
export const Phone: Story = { tags: ['visual-phone'] }
