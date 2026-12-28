import userEvent from '@testing-library/user-event'
import { renderRoutes } from 'strata-react/testing'
import { expect, it, vi } from 'vite-plus/test'
import type { RunOut } from '../../src/api'
import { mock } from '../../src/mocks/handlers'
import made from '../../src/mocks/post-island-runs.json'
import { RunRound } from '../../src/runs'
import { screen, waitFor } from '../utils/render'

it('says so when the last puzzle is done and saved', async () => {
  const run = made.runs[0] as RunOut
  mock.runs.set(7, { ...run, id: 7, puzzles: run.puzzles.map(one => ({ ...one, tries: 1, done: one.position > 0 })) })
  const onEnd = vi.fn<() => void>()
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
            onEnd={onEnd}
            draw={(_puzzle, _number, onTry) => <button onClick={() => onTry(true)}>Do it</button>}
          />
        ),
      },
    ],
    { route: '/' },
  )
  await user.click(await screen.findByRole('button', { name: 'Do it' }, { timeout: 20_000 }))
  await waitFor(() => expect(onEnd).toHaveBeenCalledOnce(), { timeout: 10_000 })
})
