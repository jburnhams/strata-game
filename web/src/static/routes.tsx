import { MemoryStorageBackend } from '@ignifx/core'
import { lazy, Suspense, useState } from 'react'
import { type RouteObject, useNavigate } from 'react-router'
import { ButtonLink, Skeleton } from 'strata-react'
import { findGame } from '../games/registry'
import { bundled } from '../publish'
import { PUBLISHED } from './games'

function Shelf() {
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl content-start gap-6 bg-background p-6">
      <h1 className="type-title">Which game shall we play?</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {PUBLISHED.map(game => (
          <li key={game.slug} className="grid gap-3 overflow-hidden rounded-surface border border-border bg-card pb-3">
            <img src={bundled(`cards/${game.slug}.jpg`)} alt="" width={1200} height={630} className="h-auto w-full" />
            <div className="grid gap-2 px-3">
              <p className="type-body">{game.summary}</p>
              <ButtonLink to={`/${game.slug}`} variant="default">
                Play {game.title}
              </ButtonLink>
            </div>
          </li>
        ))}
      </ul>
      <footer className="type-caption text-muted-foreground">
        <a href={bundled('credits.json')}>Credits and licences</a>. Some sounds are Powered by Stability AI.
      </footer>
    </main>
  )
}

const PostIsland = lazy(findGame('post-island')!.load)

function Play() {
  const navigate = useNavigate()
  const [storage] = useState(() => new MemoryStorageBackend())
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <PostIsland storage={storage} onExit={() => void navigate('/')} />
    </Suspense>
  )
}

export const routes: RouteObject[] = [
  { path: '/post-island', element: <Play /> },
  { path: '*', element: <Shelf /> },
]
