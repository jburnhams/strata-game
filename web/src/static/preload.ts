// Everything a game needs, fetched before it opens, so a first visit is not a blank board that fills in bit by bit.
import { useEffect, useState } from 'react'
import manifest from '../../publish.json'
import { etchInstanceUrl, etchSoundUrl } from '../api'
import { findGame } from '../games/registry'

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
