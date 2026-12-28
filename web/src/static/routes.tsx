import { lazy, Suspense } from 'react'
import { type RouteObject, useNavigate } from 'react-router'
import { findGame } from '../games/registry'
import { GameGuard } from '../screens/GameGuard'
import { Loading } from '../screens/Loading'
import { usePreload } from './preload'
import { SHELF } from './shelf'
import { ShelfCard } from './ShelfCard'

const Games = ({ games }: { games: readonly (typeof SHELF)[number][] }) => (
  <ul className="grid gap-4 sm:grid-cols-2">
    {games.map(({ slug, title, summary }) => (
      <ShelfCard key={slug} slug={slug} title={title} summary={summary} />
    ))}
  </ul>
)

function Shelf() {
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl content-start gap-6 bg-background p-6">
      <h1 className="type-title">Which game shall we play?</h1>
      <Games games={SHELF.filter(game => !game.draft)} />
      <h2 className="type-heading">Draft games</h2>
      <Games games={SHELF.filter(game => game.draft)} />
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
  { path: '*', element: <Shelf /> },
]
