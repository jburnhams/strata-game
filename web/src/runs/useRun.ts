import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParam } from 'strata-react'
import { api, keys } from '../api'

/** The run in the address, or '' for none. */
export const useRunParam = () => useSearchParam<string>('run', { default: '', parse: value => /^[1-9]\d*$/.test(value) })

/** A game's run, which the server makes and keeps. Its number is in the address (`?run=12`), so a reload goes on with it. */
export function useRun(slug: string, playerId?: number) {
  const [run, setRun] = useRunParam()
  const client = useQueryClient()
  const starting = useMutation({
    mutationFn: ({ level, chapter }: { level?: number; chapter?: string }) =>
      api.post('/api/games/{game_slug}/runs', { path: { game_slug: slug }, json: { profile_id: playerId, level, chapter } }),
  })
  const open = (what: { level?: number; chapter?: string }) =>
    starting.mutate(what, {
      onSuccess: made => {
        client.setQueryData(keys.run(made.id), made)
        setRun(String(made.id))
      },
    })
  return {
    id: run ? Number(run) : null,
    /** At this level, or with none given at the player's own. */
    start: (level?: number) => open({ level }),
    /** Fresh levels of one chapter. */
    startChapter: (chapter: string) => open({ chapter }),
    starting: starting.isPending,
    failed: starting.isError,
    close: () => {
      starting.reset() // one still on its way no longer opens when it comes
      setRun(null)
    },
  }
}
