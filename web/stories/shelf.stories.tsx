import type { Meta, StoryObj } from '@storybook/react-vite'
import { profilesEmpty, profilesError, profilesLoading, scoresEmpty } from '../src/mocks/handlers'
import { AppAt } from './app-at'

const meta = {
  title: 'Screens/Shelf',
  render: () => <AppAt route="/" />,
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Ready: Story = {}
export const Loading: Story = { beforeEach: ({ msw }) => msw.use(profilesLoading) }
export const Empty: Story = { beforeEach: ({ msw }) => msw.use(profilesEmpty, scoresEmpty) }
export const ServerError: Story = { beforeEach: ({ msw }) => msw.use(profilesError) }
export const Phone: Story = { tags: ['visual-phone'] }
