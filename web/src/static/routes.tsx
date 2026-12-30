import { lazy, Suspense } from 'react'
import { type RouteObject, useNavigate } from 'react-router'
import { ButtonLink } from 'strata-react'
import { findGame } from '../games/registry'
import { GameGuard } from '../screens/GameGuard'
import { Loading } from '../screens/Loading'
import { PictureSettings } from '../screens/PictureSettings'
import { ShelfCard, ShelfGrid } from '../screens/Shelf'
import { bundled } from '../publish'
import { usePreload } from './preload'
import { SHELF } from './shelf'

const Games = ({ games }: { games: readonly (typeof SHELF)[number][] }) => (
  <ShelfGrid>
    {games.map(({ slug, title, summary }) => (
      <ShelfCard key={slug} to={`/${slug}`} picture={bundled(`cards/${slug}.jpg`)} video={bundled(`cards/${slug}.mp4`)} summary={summary}>
        <ButtonLink to={`/${slug}`} variant="default">
          Play {title}
        </ButtonLink>
      </ShelfCard>
    ))}
  </ShelfGrid>
)

function Shelf() {
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl content-start gap-6 bg-background p-6">
      <h1 className="type-title">Which game shall we play?</h1>
      <Games games={SHELF.filter(game => !game.draft)} />
      <h2 className="type-heading">Draft games</h2>
      <Games games={SHELF.filter(game => game.draft)} />
      <ButtonLink to="/settings" variant="outline" className="justify-self-start">
        Picture settings
      </ButtonLink>
    </main>
  )
}

function Settings() {
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl content-start gap-6 bg-background p-6">
      <ButtonLink to="/" variant="outline" className="justify-self-start">
        Back to the games
      </ButtonLink>
      <h1 className="type-title">Picture settings</h1>
      <PictureSettings />
    </main>
  )
}

const PLAYS = SHELF.map(game => ({ ...game, View: lazy(findGame(game.slug)!.load) }))

function Play({ slug, title, View }: (typeof PLAYS)[number]) {
  const navigate = useNavigate()
  const { done, total } = usePreload(slug)
  const loading = <Loading slug={slug} title={title} share={done / total} />
  if (done < total) return loading
  return (
    <GameGuard home="/">
      <Suspense fallback={loading}>
        <View onExit={() => void navigate('/')} />
      </Suspense>
    </GameGuard>
  )
}

export const routes: RouteObject[] = [
  ...PLAYS.map(game => ({ path: `/${game.slug}`, element: <Play key={game.slug} {...game} /> })),
  { path: '/settings', element: <Settings /> },
  { path: '*', element: <Shelf /> },
]
