import userEvent from '@testing-library/user-event'
import { renderRoutes } from 'strata-react/testing'
import { expect, it, vi } from 'vite-plus/test'
import type { RunOut } from '../../src/api'
import { mock } from '../../src/mocks/handlers'
import made from '../../src/mocks/post-island-runs.json'
import { RunRound } from '../../src/runs'
import { screen, waitFor } from '../utils/render'

it('goes on to the next level when the last puzzle is done, or to another set when asked', async () => {
  const run = made.runs[0] as RunOut
  mock.runs.set(7, { ...run, id: 7, puzzles: run.puzzles.map(one => ({ ...one, tries: 1, done: one.position > 0 })) })
  const onStart = vi.fn<(level: number) => void>()
  const user = userEvent.setup()
  renderRoutes(
    [
      {
        path: '/',
        element: (
          <RunRound
            id={7}
            busy={false}
            doneWord="done"
            onStart={onStart}
            draw={(_puzzle, _number, onTry) => <button onClick={() => onTry(true)}>Do it</button>}
          />
        ),
      },
    ],
    { route: '/' },
  )
  await user.click(await screen.findByRole('button', { name: /^(New set|Next level)$/ }, { timeout: 20_000 }))
  expect(onStart).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Do it' }))
  await waitFor(() => expect(onStart).toHaveBeenCalledTimes(2), { timeout: 10_000 })
})

it('goes one level easier or harder when asked', async () => {
  mock.runs.set(7, { ...(made.runs[0] as RunOut), id: 7, level: 3 })
  const onStart = vi.fn<(level: number) => void>()
  const user = userEvent.setup()
  renderRoutes([{ path: '/', element: <RunRound id={7} busy={false} doneWord="done" onStart={onStart} draw={() => null} /> }], {
    route: '/',
  })
  await user.click(await screen.findByRole('button', { name: 'Easier' }, { timeout: 20_000 }))
  await user.click(screen.getByRole('button', { name: 'Harder' }))
  expect(onStart.mock.calls).toEqual([[2], [4]])
})
