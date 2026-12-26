import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParam } from 'strata-react'
import { api, keys } from '../api'

/** A game's run, which the server makes and keeps. Its number is in the address (`?run=12`), so a reload goes on with it. */
export function useRun(slug: string, playerId?: number) {
  const [run, setRun] = useSearchParam<string>('run', { default: '', parse: value => /^\d+$/.test(value) })
  const client = useQueryClient()
  const starting = useMutation({
    mutationFn: (level?: number) =>
      api.post('/api/games/{game_slug}/runs', { path: { game_slug: slug }, json: { profile_id: playerId, level } }),
    onSuccess: made => {
      client.setQueryData(keys.run(made.id), made)
      setRun(String(made.id))
    },
  })
  return {
    id: run ? Number(run) : null,
    /** At this level, or with none given at the player's own. */
    start: (level?: number) => starting.mutate(level),
    starting: starting.isPending,
    failed: starting.isError,
    close: () => setRun(null),
  }
}
