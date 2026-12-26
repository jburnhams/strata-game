import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'
import { BoingBoxView } from '../src/games/boing-box/BoingBoxView'
import { Playground2DView } from '../src/games/playground-2d/Playground2DView'
import { PostIslandView } from '../src/games/post-island/PostIslandView'
import type { RunOut } from '../src/api'
import { mock } from '../src/mocks/handlers'
import made from '../src/mocks/post-island-runs.json'
import { AppAt } from './app-at'

const meta = {
  title: 'Screens/Play',
  render: () => <BoingBoxView webgpuAvailable={false} onExit={() => undefined} />,
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const WebGpuFallback: Story = {}
export const Playground2DFallback: Story = {
  render: () => <Playground2DView webgpuAvailable={false} onExit={() => undefined} />,
}
const postIsland = (route: string) => (
  <MemoryRouter initialEntries={[route]}>
    <PostIslandView webgpuAvailable={false} onExit={() => undefined} />
  </MemoryRouter>
)
export const PostIslandFallback: Story = { render: () => postIsland('/') }
export const PostIslandPhone: Story = { ...PostIslandFallback, tags: ['visual-phone'] }
export const PostIslandBag: Story = {
  beforeEach: () => void mock.runs.set(1, { ...(made.runs[11] as RunOut), id: 1 }),
  render: () => postIsland('/?run=1'),
}
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
export const Phone: Story = { tags: ['visual-phone'] }
