import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'
import { Playground3DView } from '../src/games/playground-3d/Playground3DView'
import { PostIslandView } from '../src/games/post-island/PostIslandView'
import { AppAt } from './app-at'

const postIsland = (route: string) => (
  <MemoryRouter initialEntries={[route]}>
    <PostIslandView webgpuAvailable={false} onExit={() => undefined} />
  </MemoryRouter>
)

const meta = {
  title: 'Screens/Play',
  render: () => postIsland('/'),
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const PostIslandFallback: Story = {}
export const PostIslandPhone: Story = { tags: ['visual-phone'] }
export const PostIslandBag: Story = { render: () => postIsland('/?bag=12-1') }
export const Playground3DFallback: Story = {
  render: () => <Playground3DView webgpuAvailable={false} onExit={() => undefined} />,
}
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
