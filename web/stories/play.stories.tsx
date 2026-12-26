import type { Meta, StoryObj } from '@storybook/react-vite'
import { BoingBoxView } from '../src/games/boing-box/BoingBoxView'
import { AppAt } from './app-at'

const meta = {
  title: 'Screens/Play',
  render: () => <BoingBoxView webgpuAvailable={false} onExit={() => undefined} />,
  tags: ['visual-wide'],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const WebGpuFallback: Story = {}
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
export const Phone: Story = { tags: ['visual-phone'] }
