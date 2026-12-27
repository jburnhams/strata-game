import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api, keys, type RunOut } from '../api'
import { tellFlashtap, useFromFlashtap } from './flashtap'
import type { Go } from './Round'

type Record = { readonly tries: number; readonly done: boolean; readonly helped: boolean }
type Sent = Go & { readonly run: number }

/**
 * A run for a game that fills the screen and draws everything itself, where `RunRound` draws a bar of buttons over a page.
 * The game says how each go went, and asks for the next puzzle when it has finished showing off about the last.
 */
export function usePlay<P>(id: number | null, start: (level?: number) => void) {
  const client = useQueryClient()
  const load = useQuery({
    queryKey: keys.run(id ?? 0),
    queryFn: () => api.get('/api/runs/{run_id}', { path: { run_id: id! } }),
    enabled: id !== null,
    staleTime: Infinity, // a refresh in the middle of a game must not take anything back
  })
  const run = load.data
  const [state, setState] = useState<{ of: number; position: number; record: readonly Record[]; over: boolean }>()
  let now = state
  if (run && now?.of !== run.id) {
    const record = run.puzzles.map(({ tries, done, helped }) => ({ tries, done, helped }))
    // Someone coming back goes on from the first puzzle they have not done.
    now = {
      of: run.id,
      position: Math.max(
        0,
        record.findIndex(({ done }) => !done),
      ),
      record,
      over: record.every(({ done }) => done),
    }
    setState(now)
  }
  // Each go says how its puzzle has gone so far, so the last one about a puzzle stands for those before it. One that is not
  // saved is kept here until it is, whatever is saved after it.
  const [owed, setOwed] = useState<readonly Sent[]>([])
  const owing = useRef(owed) // the same, for somebody who waits for it
  const settle = (go: Sent, ...still: Sent[]) => {
    owing.current = [...owing.current.filter(({ run, position }) => run !== go.run || position !== go.position), ...still]
    setOwed(owing.current)
  }
  const report = useMutation({
    mutationFn: ({ run, position, ...go }: Sent) =>
      api.put('/api/runs/{run_id}/puzzles/{position}', { path: { run_id: run, position }, json: go }),
    retry: 2,
    scope: { id: `run-${id}` }, // one at a time, so an earlier go never lands on a later one
    onError: (_, go) => settle(go, go),
    onSuccess: (after: RunOut, go) => {
      settle(go)
      client.setQueryData(keys.run(after.id), after)
      void client.invalidateQueries({ queryKey: keys.progress(after.profile_id) })
    },
  })
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const save = (go: Sent) => {
    saving.current = report.mutateAsync(go).catch(() => undefined) // `unsaved` says so
  }
  const place = now?.of === run?.id ? now : undefined
  // Flashtap hears that it is over once the last go is saved and the game has finished showing off about it.
  const flashtap = useFromFlashtap()
  const told = flashtap && run && place?.over && run.puzzles.every(({ done }) => done) ? run.id : null
  useEffect(() => {
    if (told !== null) tellFlashtap(told)
  }, [told])
  // A game answers seconds after the press that led to it, and says how a go went and asks for the next in one breath, so
  // both work from what is so then and not from what was so when they were made.
  const latest = useRef(place)
  latest.current = place
  const set = (next: NonNullable<typeof place>) => {
    latest.current = next
    setState(next)
  }
  return {
    run,
    failed: load.isError,
    /** Flashtap opened this run and decides what comes next, so there is no way out, choice of level or other run. */
    flashtap,
    /** Goes that could not be saved, with a way to try them all again. */
    unsaved: owed.length > 0 && !report.isPending ? () => owed.forEach(save) : null,
    /** The puzzle to play. */
    puzzle: run && place ? (run.puzzles[place.position]!.puzzle as unknown as P) : null,
    position: place?.position ?? 0,
    tries: place?.record[place.position]?.tries ?? 0,
    done: place?.record.filter(({ done }) => done).length ?? 0,
    onTry: (done: boolean, helped = false) => {
      const place = latest.current!
      const before = place.record[place.position]!
      if (before.done) return // playing it again is for fun
      const after = { tries: before.tries + 1, done, helped: before.helped || helped }
      set({ ...place, record: place.record.with(place.position, after) })
      save({ run: place.of, position: place.position, ...after })
    },
    /** On to the next puzzle that is not done. Answers false when there is none, and the run is over. */
    next: () => {
      const place = latest.current!
      const later = place.record.findIndex(({ done }, at) => at > place.position && !done)
      const position = later < 0 ? place.record.findIndex(({ done }) => !done) : later
      if (position < 0) {
        set({ ...place, over: true })
        return false
      }
      set({ ...place, position })
      return true
    },
    /**
     * Another run: at this level, or at the one that comes next. For Flashtap only the same one, asked for again.
     * Answers false when it stays with this run, as the next level comes from its goes and one could not be saved.
     */
    again: async (level?: number) => {
      if (flashtap) void load.refetch()
      else if (level !== undefined) start(level)
      else {
        await saving.current
        if (owing.current.length > 0) return false
        start(client.getQueryData<RunOut>(keys.run(id ?? 0))?.next_level)
      }
      return true
    },
  }
}
