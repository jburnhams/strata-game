// The game's picture and a bar while its files come, so a first visit is not a blank board that fills in bit by bit.
import { useEffect, useState } from 'react'
import { Meter } from 'strata-react'
import manifest from '../../publish.json'
import { etchInstanceUrl, etchSoundUrl } from '../api'
import { findGame } from '../games/registry'
import { bundled } from '../publish'

/** The game's code, models and sounds, counted off as each arrives. One that fails is counted too: the game has stand-ins. */
export function usePreload(slug: string): { done: number; total: number } {
  const wanted = manifest.games.find(game => game.slug === slug)!
  const files = [...wanted.models.map(etchInstanceUrl), ...wanted.sounds.map(etchSoundUrl)]
  const [done, setDone] = useState(0)
  useEffect(() => {
    let gone = false
    const count = () => !gone && setDone(n => n + 1)
    findGame(slug)!.load().then(count, count)
    for (const file of files) {
      fetch(file)
        .then(answer => answer.arrayBuffer())
        .then(count, count)
    }
    return () => {
      gone = true
      setDone(0)
    }
    // The list is fixed for a slug.
  }, [slug])
  return { done, total: files.length + 1 }
}

export function Loading({ slug, done, total }: { slug: string; done: number; total: number }) {
  return (
    <main className="grid min-h-screen place-content-center justify-items-center gap-4 bg-background p-4">
      <img src={bundled(`cards/${slug}.jpg`)} alt="" width={1200} height={630} className="h-auto w-full max-w-2xl rounded-surface" />
      <div className="w-full max-w-sm">
        <Meter label="Loading" value={done} max={total} valueText={`${Math.round((100 * done) / total)}%`} />
      </div>
    </main>
  )
}
