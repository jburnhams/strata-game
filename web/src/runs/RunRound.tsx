import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect } from 'react'
import { Button, DataView, EmptyState, Skeleton, useLoad } from 'strata-react'
import { api, keys, type RunOut } from '../api'
import { tellFlashtap, useFromFlashtap } from './flashtap'
import { type Go, REST, Round } from './Round'

type RunPuzzle = RunOut['puzzles'][number]['puzzle']

type RunRoundProps<P extends RunPuzzle = RunPuzzle> = {
  id: number
  doneWord: string
  draw: (puzzle: P, number: number, onTry: (done: boolean, helped?: boolean) => void, run: RunOut) => ReactNode
  /** Start another run: `useRun`'s `start`. */
  onStart: (level: number) => void
  /** Told when every puzzle is done, for a run that is not followed by another. Then there is no choice of level either. */
  onEnd?: () => void
  busy: boolean
  /** The game's own controls, first in the row. */
  children?: ReactNode
  /** See `Round`. */
  floating?: boolean
}

/** Says once that every puzzle is done and saved, after a moment to enjoy the last. */
function Finished({ id }: { id: number }) {
  useEffect(() => {
    const timer = setTimeout(() => tellFlashtap(id), REST)
    return () => clearTimeout(timer)
  }, [id])
  return null
}

/** A run from the server: its level, going easier or harder, and each go reported as it ends. */
export function RunRound<P extends RunPuzzle = RunPuzzle>(props: RunRoundProps<P>) {
  return <OneRun key={props.id} {...props} /> // so nothing about one run is said of the next
}

function OneRun<P extends RunPuzzle>({ id, doneWord, draw, onStart, onEnd, busy, children, floating }: RunRoundProps<P>) {
  const client = useQueryClient()
  const flashtap = useFromFlashtap()
  const load = useLoad({ queryKey: keys.run(id), queryFn: () => api.get('/api/runs/{run_id}', { path: { run_id: id } }) })
  const report = useMutation({
    mutationFn: ({ position, ...go }: Go) => api.put('/api/runs/{run_id}/puzzles/{position}', { path: { run_id: id, position }, json: go }),
    retry: 2,
    scope: { id: `run-${id}` }, // one at a time, so an earlier go never lands on a later one
    onSuccess: run => {
      client.setQueryData(keys.run(id), run)
      void client.invalidateQueries({ queryKey: keys.progress(run.profile_id) })
    },
  })
  return (
    <DataView
      state={load}
      isEmpty={run => run.puzzles.length === 0}
      skeleton={<Skeleton className="h-96" />}
      empty={<EmptyState title="There is nothing in this one." />}
    >
      {run => (
        <Round
          floating={floating}
          key={run.id}
          turns={run.puzzles}
          doneWord={doneWord}
          onGo={go => report.mutate(go)}
          onEnd={() => {
            // The next level is only known once the last go is saved.
            if (flashtap || busy || report.isPending || report.isError) return
            if (onEnd) onEnd()
            else onStart(run.next_level)
          }}
          draw={(puzzle, number, onTry) => draw(puzzle as P, number, onTry, run)}
        >
          {children}
          {flashtap ? (
            run.puzzles.every(({ done }) => done) && <Finished id={run.id} />
          ) : onEnd ? null : (
            <>
              <Button size="sm" variant="outline" disabled={busy || run.level === 1} onClick={() => onStart(run.level - 1)}>
                Easier
              </Button>
              <span className="type-body-sm">
                Level {run.level} of {run.levels}: {run.name}
              </span>
              <Button size="sm" variant="outline" disabled={busy || run.level === run.levels} onClick={() => onStart(run.level + 1)}>
                Harder
              </Button>
              {/* The next set may be an easier one, and then nothing is said about it. */}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(run.next_level)}>
                {run.next_level > run.level ? 'Next level' : 'New set'}
              </Button>
            </>
          )}
          {report.isError && (
            <span role="alert" className="type-body-sm text-danger">
              That go was not saved.{' '}
              <Button size="sm" variant="outline" onClick={() => report.mutate(report.variables)}>
                Save it again
              </Button>
            </span>
          )}
        </Round>
      )}
    </DataView>
  )
}
