import { lazy, Suspense } from 'react'
import { type RouteObject, useNavigate } from 'react-router'
import { ButtonLink } from 'strata-react'
import { findGame } from '../games/registry'
import { bundled } from '../publish'
import { Loading } from '../screens/Loading'
import { usePreload } from './preload'
import { SHELF } from './shelf'

function Shelf() {
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl content-start gap-6 bg-background p-6">
      <h1 className="type-title">Which game shall we play?</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SHELF.map(game => (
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
  const { done, total } = usePreload('post-island')
  const loading = <Loading slug="post-island" title="Post Island" share={done / total} />
  if (done < total) return loading
  return (
    <Suspense fallback={loading}>
      <PostIsland onExit={() => void navigate('/')} />
    </Suspense>
  )
}

export const routes: RouteObject[] = [
  { path: '/post-island', element: <Play /> },
  { path: '*', element: <Shelf /> },
]
