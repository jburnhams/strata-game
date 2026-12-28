import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'
import { Playground3DView } from '../src/games/playground-3d/Playground3DView'
import { CubeCakesView } from '../src/games/cube-cakes/CubeCakesView'
import { PotionShopView } from '../src/games/potion-shop/PotionShopView'
import { PostIslandView } from '../src/games/post-island/PostIslandView'
import { CHAPTERS as MAZE_CHAPTERS } from '../src/games/treasure-maze/chapters'
import { LEVELS as MAZES } from '../src/games/treasure-maze/rules'
import { TreasureMazeView } from '../src/games/treasure-maze/TreasureMazeView'
import { TurnTheDayView } from '../src/games/turn-the-day/TurnTheDayView'
import type { RunOut } from '../src/api'
import { ChapterMap } from '../src/chapters/ChapterMap'
import { standings } from '../src/chapters/progress'
import { CHAPTERS } from '../src/games/post-island/chapters'
import { LEVELS } from '../src/games/post-island/rules'
import { SillyTheatreView } from '../src/games/silly-theatre/SillyTheatreView'
import { WorldExplorerView } from '../src/games/world-explorer/WorldExplorerView'
import { clearWorldCatalogCache } from '../src/games/world'
import { mock, taxonomyConceptsError, worldTownError } from '../src/mocks/handlers'
import made from '../src/mocks/post-island-runs.json'
import sillyTheatreMade from '../src/mocks/silly-theatre-runs.json'
import turnTheDayMade from '../src/mocks/turn-the-day-runs.json'
import { AppAt } from './app-at'

/** The run that opens on a hand of cards to put in order, whatever its number is now. */
const HAND_RUN = made.runs.find(run => run.name === 'Put them in order') as RunOut

const postIsland = (route: string) => (
  <MemoryRouter initialEntries={[route]}>
    <PostIslandView webgpuAvailable={false} onExit={() => undefined} />
  </MemoryRouter>
)

const sillyTheatre = (route: string) => (
  <MemoryRouter initialEntries={[route]}>
    <SillyTheatreView webgpuAvailable={false} onExit={() => undefined} />
  </MemoryRouter>
)

/** Mazes with the map beside them, and arrows to walk by. */
const MAZE_UP_CLOSE = MAZES.filter(({ chapter }) => chapter === MAZE_CHAPTERS[4]!.id)

const playground = () => (
  <MemoryRouter>
    <Playground3DView webgpuAvailable={false} onExit={() => undefined} />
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
export const PostIslandBag: Story = {
  beforeEach: () => void mock.runs.set(1, { ...HAND_RUN, id: 1 }),
  render: () => postIsland('/?run=1'),
}
/** Upright, Go is beside the cards to pick from, along the bottom. */
export const PostIslandBagPhone: Story = { ...PostIslandBag, tags: ['visual-phone'] }
export const PostIslandPhoneLandscape: Story = {
  tags: ['visual-phone-landscape'],
  beforeEach: () => {
    mock.runs.set(1, { ...HAND_RUN, id: 1 })
  },
  render: () => postIsland('/?run=1'),
}
const donePart = LEVELS.filter(({ chapter, bonus }) => chapter === CHAPTERS[0]!.id && !bonus).map(({ id }) => id)
const nothing = () => undefined
const chapterMap = () => (
  <ChapterMap
    book={{
      chapters: CHAPTERS,
      standing: standings(CHAPTERS, LEVELS, { done: donePart, opened: [] }),
      done: donePart,
      page: { on: 'map' },
      turn: 0,
      unsaved: false,
      goTo: nothing,
      leave: nothing,
      finish: nothing,
      unlock: nothing,
    }}
    muted
    onFresh={nothing}
  />
)
export const Chapters: Story = { render: chapterMap }
export const ChaptersPhone: Story = { tags: ['visual-phone'], render: chapterMap }

export const CubeCakesFallback: Story = {
  render: () => (
    <MemoryRouter>
      <CubeCakesView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const PotionShopFallback: Story = {
  render: () => (
    <MemoryRouter>
      <PotionShopView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TurnTheDayFallback: Story = {
  render: () => (
    <MemoryRouter>
      <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TurnTheDayPhone: Story = {
  tags: ['visual-phone'],
  render: () => (
    <MemoryRouter>
      <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TreasureMazeFallback: Story = {
  render: () => (
    <MemoryRouter>
      <TreasureMazeView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TreasureMazeRun: Story = {
  beforeEach: () => {
    const run = turnTheDayMade.runs[0] as RunOut
    const puzzles = MAZE_UP_CLOSE.map((puzzle, position) => ({ ...run.puzzles[0]!, position, name: puzzle.name, puzzle }))
    mock.runs.set(1, { ...run, id: 1, puzzles: puzzles as unknown as RunOut['puzzles'] })
  },
  render: () => (
    <MemoryRouter initialEntries={['/?run=1']}>
      <TreasureMazeView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TreasureMazeRunPhone: Story = { ...TreasureMazeRun, tags: ['visual-phone'] }
export const TreasureMazeRunPhoneLandscape: Story = { ...TreasureMazeRun, tags: ['visual-phone-landscape'] }
export const TurnTheDayTickets: Story = {
  beforeEach: () => void mock.runs.set(1, { ...(turnTheDayMade.runs[8] as RunOut), id: 1 }),
  render: () => (
    <MemoryRouter initialEntries={['/?run=1']}>
      <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const TurnTheDayTicketsPhone: Story = { ...TurnTheDayTickets, tags: ['visual-phone'] }
export const TurnTheDayTicketsPhoneLandscape: Story = { ...TurnTheDayTickets, tags: ['visual-phone-landscape'] }
export const SillyTheatreRequests: Story = {
  render: () => sillyTheatre('/'),
}
export const SillyTheatreRun: Story = {
  beforeEach: () => void mock.runs.set(1, { ...(sillyTheatreMade.runs[0] as RunOut), id: 1 }),
  render: () => sillyTheatre('/?run=1'),
}
export const SillyTheatrePhone: Story = {
  ...SillyTheatreRun,
  tags: ['visual-phone'],
}
export const SillyTheatrePhoneLandscape: Story = {
  tags: ['visual-phone-landscape'],
  beforeEach: () => {
    mock.runs.set(1, { ...(sillyTheatreMade.runs[0] as RunOut), id: 1 })
  },
  render: () => sillyTheatre('/?run=1'),
}
export const SillyTheatreReading: Story = {
  beforeEach: () => void mock.runs.set(7, { ...(sillyTheatreMade.runs[6] as RunOut), id: 7 }),
  render: () => sillyTheatre('/?run=7'),
}
export const Playground3DFallback: Story = {
  render: playground,
}
export const SillyTheatreTaxonomyError: Story = {
  beforeEach: ({ msw }) => {
    clearWorldCatalogCache()
    msw.use(taxonomyConceptsError)
  },
  render: () => sillyTheatre('/'),
}
export const Playground3DPhone: Story = { ...Playground3DFallback, tags: ['visual-phone'] }
export const Playground3DTaxonomyError: Story = {
  beforeEach: ({ msw }) => {
    clearWorldCatalogCache()
    msw.use(taxonomyConceptsError)
  },
  render: playground,
}
export const WorldExplorerFallback: Story = {
  render: () => (
    <MemoryRouter>
      <WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const WorldExplorerInterior: Story = {
  render: () => (
    <MemoryRouter>
      <WorldExplorerView initialMode="interior" initialPack="house_42" webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const WorldExplorerPhone: Story = {
  tags: ['visual-phone'],
  render: () => (
    <MemoryRouter>
      <WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const WorldExplorerPhoneLandscape: Story = { ...WorldExplorerInterior, tags: ['visual-phone-landscape'] }
export const WorldExplorerError: Story = {
  beforeEach: ({ msw }) => {
    msw.use(worldTownError)
  },
  render: () => (
    <MemoryRouter>
      <WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />
    </MemoryRouter>
  ),
}
export const MissingGame: Story = { render: () => <AppAt route="/games/missing" /> }
