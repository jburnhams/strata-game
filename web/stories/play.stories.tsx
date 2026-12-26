import type { Meta, StoryObj } from '@storybook/react-vite'
import { BoingBoxView } from '../src/games/boing-box/BoingBoxView'
import { Playground2DView } from '../src/games/playground-2d/Playground2DView'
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
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
export const Phone: Story = { tags: ['visual-phone'] }
