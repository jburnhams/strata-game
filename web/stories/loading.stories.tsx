import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { Loading } from '../src/screens/Loading'

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><path fill="#4a2d19" d="M0 0h1200v630H0z"/><circle cx="600" cy="315" r="160" fill="#c79bff"/></svg>'

const meta = {
  title: 'Screens/Loading',
  component: Loading,
  args: { slug: 'potion-shop', title: 'Potion Shop', share: 0.4 },
  tags: ['visual-wide'],
} satisfies Meta<typeof Loading>
export default meta
type Story = StoryObj<typeof meta>

export const Picture: Story = {
  beforeEach: ({ msw }) =>
    msw.use(http.get('*/api/cards/*', () => new HttpResponse(PICTURE, { headers: { 'Content-Type': 'image/svg+xml' } }))),
}
export const Phone: Story = { ...Picture, tags: ['visual-phone'] }
export const NoPicture: Story = {
  beforeEach: ({ msw }) => msw.use(http.get('*/api/cards/*', () => new HttpResponse(null, { status: 404 }))),
}
