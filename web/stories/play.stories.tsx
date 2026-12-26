import type { Meta, StoryObj } from '@storybook/react-vite'
import { PostIslandView } from '../src/games/post-island/PostIslandView'
import { AppAt } from './app-at'

const meta = {
  title: 'Screens/Play',
  render: () => <PostIslandView webgpuAvailable={false} onExit={() => undefined} />,
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const PostIslandFallback: Story = {}
export const PostIslandPhone: Story = { tags: ['visual-phone'] }
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
