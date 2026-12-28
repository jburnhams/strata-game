import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParam } from 'strata-react'
import { api, keys } from '../api'
import { STATIC } from '../publish'

/** The run in the address, or '' for none. */
export const useRunParam = () => {
  const [run, setRun] = useSearchParam<string>('run', { default: '', parse: value => /^[1-9]\d*$/.test(value) })
  // Only a server can answer for a run, so the static edition has none.
  return [STATIC ? '' : run, setRun] as const
}

/** A game's run, which the server makes and keeps. Its number is in the address (`?run=12`), so a reload goes on with it. */
export function useRun(slug: string, playerId?: number) {
  const [run, setRun] = useRunParam()
  const client = useQueryClient()
  const starting = useMutation({
    mutationFn: (chapter: string) =>
      api.post('/api/games/{game_slug}/runs', { path: { game_slug: slug }, json: { profile_id: playerId, chapter } }),
  })
  const startChapter = (chapter: string) =>
    starting.mutate(chapter, {
      onSuccess: made => {
        client.setQueryData(keys.run(made.id), made)
        setRun(String(made.id))
      },
    })
  return {
    id: run ? Number(run) : null,
    /** Fresh levels of one chapter. */
    startChapter,
    starting: starting.isPending,
    failed: starting.isError,
    close: () => {
      starting.reset() // one still on its way no longer opens when it comes
      setRun(null)
    },
  }
}
