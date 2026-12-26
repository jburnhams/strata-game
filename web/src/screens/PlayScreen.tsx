import { MemoryStorageBackend } from '@ignifx/core'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, ButtonLink, EmptyState, Skeleton, useLoad } from 'strata-react'
import { createHttpStorageBackend } from 'strata-react/game'
import { api, keys, storageBaseUrl } from '../api'
import { findGame, type GameDefinition, type RunResult } from '../games/registry'

export function PlayScreen({ webgpuAvailable }: { webgpuAvailable?: boolean }) {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const game = findGame(slug)
  const settingsLoad = useLoad({ queryKey: keys.settings, queryFn: () => api.get('/api/settings') })

  const playerParam = params.get('player')
  const parsedPlayer = playerParam ? Number(playerParam) : NaN
  const profileId = Number.isInteger(parsedPlayer) && parsedPlayer > 0 ? parsedPlayer : null
  const mode = params.get('mode') ?? undefined
  const pack = params.get('pack') ?? undefined

  if (!game) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6">
        <EmptyState
          title="No such game"
          action={
            <ButtonLink to="/" variant="default">
              Back to games
            </ButtonLink>
          }
        >
          That game is not on the shelf.
        </EmptyState>
      </div>
    )
  }

  if (settingsLoad.status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6">
        <Skeleton className="h-64 w-full max-w-2xl" />
      </div>
    )
  }

  const defaultLook = settingsLoad.status === 'ready' ? settingsLoad.data.default_look : undefined
  const sessionKey = [game.slug, profileId ?? 'none', mode ?? '', pack ?? ''].join('|')

  return (
    <GameSession
      key={sessionKey}
      game={game}
      profileId={profileId}
      mode={mode}
      pack={pack}
      defaultLook={defaultLook}
      webgpuAvailable={webgpuAvailable}
    />
  )
}

function GameSession({
  game,
  profileId,
  mode,
  pack,
  defaultLook,
  webgpuAvailable,
}: {
  game: GameDefinition
  profileId: number | null
  mode?: string
  pack?: string
  defaultLook?: string
  webgpuAvailable?: boolean
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [failedRun, setFailedRun] = useState<RunResult | null>(null)
  const [savingScore, setSavingScore] = useState(false)

  const LazyGame = useMemo(() => lazy(game.load), [game])
  const storage = useMemo(
    () => (profileId !== null ? createHttpStorageBackend({ baseUrl: storageBaseUrl(profileId, game.slug) }) : new MemoryStorageBackend()),
    [game, profileId],
  )

  const submitScore = async (run: RunResult) => {
    if (profileId === null) return
    setSavingScore(true)
    try {
      await api.post('/api/scores', {
        json: {
          profile_id: profileId,
          game_slug: game.slug,
          mode: run.mode,
          pack: run.pack,
          score: run.score,
          highest_tier: run.highestTier,
          duration_s: run.durationS,
        },
      })
      setFailedRun(null)
      await queryClient.invalidateQueries({ queryKey: keys.scores(game.slug) })
      await queryClient.invalidateQueries({ queryKey: keys.system })
    } catch {
      setFailedRun(run)
    } finally {
      setSavingScore(false)
    }
  }

  return (
    <div className="relative">
      {failedRun && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-overlay border border-danger bg-card p-3"
        >
          <p className="type-body-sm text-danger">Score not saved. Check the connection and try again.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="default" disabled={savingScore} onClick={() => void submitScore(failedRun)}>
              {savingScore ? 'Saving…' : 'Retry'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setFailedRun(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
      <Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-background p-6">
            <Skeleton className="h-64 w-full max-w-2xl" />
          </div>
        }
      >
        <LazyGame
          initialMode={mode}
          initialPack={pack}
          defaultLook={defaultLook}
          storage={storage}
          playerId={profileId ?? undefined}
          webgpuAvailable={webgpuAvailable}
          onExit={() => void navigate(profileId !== null ? `/?player=${profileId}` : '/')}
          onFinishRun={run => void submitScore(run)}
        />
      </Suspense>
    </div>
  )
}
