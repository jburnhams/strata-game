// Everything a game needs, fetched before it opens, so a first visit is not a blank board that fills in bit by bit.
import { useEffect, useState } from 'react'
import manifest from '../../publish.json'
import { etchInstanceUrl, etchSoundUrl, served } from '../api'
import { lowSpec } from '../engine/quality'
import { RICH_IDS } from '../games/post-island/assets'
import { findGame } from '../games/registry'

/** The game's code, models and sounds, counted off as each arrives. One that fails is counted too: the game has stand-ins. */
export function usePreload(slug: string): { done: number; total: number } {
  const wanted = manifest.games.find(game => game.slug === slug)!
  const skipped = new Set(lowSpec() ? RICH_IDS : [])
  const repainted = wanted.painted.map(file => {
    const [id, colour] = file.split('#')
    return [Number(id), `#${colour}`] as const
  })
  const models = [...wanted.models.map(id => [id, undefined] as const), ...repainted].filter(([id]) => !skipped.has(id))
  const files = [
    ...models.map(([id, colour]) => etchInstanceUrl(id, colour)),
    ...wanted.sounds.map(etchSoundUrl),
    ...wanted.asks.map(served),
    ...wanted.wants.map(served), // one Etch had none of is a 404, counted like any other
  ]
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
