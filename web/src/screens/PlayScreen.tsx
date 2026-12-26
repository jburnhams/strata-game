import { MemoryStorageBackend } from '@ignifx/core'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ButtonLink, EmptyState, Skeleton } from 'strata-react'
import { createHttpStorageBackend } from 'strata-react/game'
import { api, keys, storageBaseUrl } from '../api'
import { findGame, type RunResult } from '../games/registry'

export function PlayScreen({ webgpuAvailable }: { webgpuAvailable?: boolean }) {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const game = findGame(slug)

  const playerParam = params.get('player')
  const profileId = playerParam ? Number(playerParam) : null
  const mode = params.get('mode') ?? undefined
  const pack = params.get('pack') ?? undefined

  const LazyGame = useMemo(() => (game ? lazy(game.load) : null), [game])
  const storage = useMemo(
    () =>
      game && profileId && Number.isFinite(profileId)
        ? createHttpStorageBackend({ baseUrl: storageBaseUrl(profileId, game.slug) })
        : new MemoryStorageBackend(),
    [game, profileId],
  )

  if (!game || !LazyGame) {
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

  const submitScore = (run: RunResult) => {
    if (!profileId || !Number.isFinite(profileId)) return
    void api
      .post('/api/scores', {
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
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: keys.scores(game.slug) })
        void queryClient.invalidateQueries({ queryKey: keys.system })
      })
  }

  return (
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
        storage={storage}
        webgpuAvailable={webgpuAvailable}
        onExit={() => void navigate('/')}
        onFinishRun={submitScore}
      />
    </Suspense>
  )
}
