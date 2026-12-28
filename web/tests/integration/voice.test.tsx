// Visits every chapter's title and every level of each game, and fails on anything said, or any button's name, that the
// game has no clip for (`tests/utils/setup.ts` reports what `speech/unlisted.ts` noted). Publishing runs this.
// Potion Shop, The Silly Theatre and Turn the Day need their 3D rooms to get this far: their own tests hold them to the
// same rule.
import { fireEvent } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ComponentType } from 'react'
import { installFakeSpeech, renderWithStrata } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { PostIslandView } from '../../src/games/post-island/PostIslandView'
import { LEVELS as ISLAND_LEVELS } from '../../src/games/post-island/rules'
import { CHAPTERS as ISLAND_CHAPTERS } from '../../src/games/post-island/chapters'
import { LINES as ISLAND_LINES } from '../../src/games/post-island/words'
import type { GameComponentProps } from '../../src/games/registry'
import { CHAPTERS as MAZE_CHAPTERS } from '../../src/games/treasure-maze/chapters'
import { LEVELS as MAZE_LEVELS } from '../../src/games/treasure-maze/rules'
import { TreasureMazeView } from '../../src/games/treasure-maze/TreasureMazeView'
import { LINES as MAZE_LINES } from '../../src/games/treasure-maze/words'
import { spokenName } from '../../src/speech/SayButtons'
import { listening } from '../../src/speech/unlisted'
import { screen, waitFor } from '../utils/render'
import { server } from '../utils/server'

type Game = {
  slug: string
  View: ComponentType<GameComponentProps>
  chapters: readonly { id: string }[]
  levels: readonly { id: string }[]
  lines: readonly string[]
}

const GAMES: readonly Game[] = [
  { slug: 'post-island', View: PostIslandView, chapters: ISLAND_CHAPTERS, levels: ISLAND_LEVELS, lines: ISLAND_LINES },
  { slug: 'treasure-maze', View: TreasureMazeView, chapters: MAZE_CHAPTERS, levels: MAZE_LEVELS, lines: MAZE_LINES },
]

const SLOW = { timeout: 60_000 }

describe('every line a game can say has a clip', () => {
  let speech: ReturnType<typeof installFakeSpeech>
  beforeEach(() => {
    localStorage.clear()
    speech = installFakeSpeech()
    server.use(http.post('*/api/speech', () => HttpResponse.json({ clips: {}, making: 0 })))
  })
  afterEach(() => speech.uninstall())

  it.each(GAMES)('$slug', { timeout: 900_000 }, async ({ slug, View, chapters, levels, lines }) => {
    // Everything open and done, so the map offers every level, bonus ones too.
    localStorage.setItem(
      `chapters:${slug}:guest`,
      JSON.stringify({ done: levels.map(level => level.id), opened: chapters.map(chapter => chapter.id) }),
    )
    const check = listening(slug, lines)
    const names = () => {
      for (const button of document.querySelectorAll('button')) {
        const name = spokenName(button)
        if (name) check(name)
      }
    }
    renderWithStrata(<View webgpuAvailable={false} onExit={() => undefined} />)
    const map = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Chapters' }, SLOW))
      await screen.findByRole('list', { name: 'All chapters' }, SLOW)
    }
    await map()
    names()
    const buttons = () =>
      [...screen.getByRole('list', { name: 'All chapters' }).querySelectorAll<HTMLButtonElement>('button[aria-label]')].map(
        button => button.ariaLabel!,
      )
    const count = buttons().length
    expect(count).toBeGreaterThan(levels.length)
    for (let at = 0; at < count; at += 1) {
      const all = screen.getByRole('list', { name: 'All chapters' }).querySelectorAll<HTMLButtonElement>('button[aria-label]')
      const surprise = all[at]!.ariaLabel!.startsWith('Surprise')
      fireEvent.click(all[at]!)
      // Surprise levels are made by the server, so the map stays until they come. Going back to it before then would find
      // the old one, which they then replace.
      if (surprise) await waitFor(() => expect(screen.queryByRole('list', { name: 'All chapters' })).not.toBeInTheDocument(), SLOW)
      names()
      await map()
    }
  })
})
