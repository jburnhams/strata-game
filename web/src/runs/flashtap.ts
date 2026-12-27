// Flashtap opens a game in a frame, on a run it has made at a level it chose: `?run=12&from=flashtap`. Then the game has
// no way out of its own and no choice of level, and says when the run is over. Flashtap reads the score from the server.
import { useSearchParam } from 'strata-react'

export function useFromFlashtap(): boolean {
  const [from] = useSearchParam<string>('from', { default: '' })
  return from === 'flashtap'
}

/** Tells the page this one is framed in that a run is over. It holds nothing private, so any page may hear it. */
export const tellFlashtap = (run: number) => window.parent.postMessage({ type: 'strata-game:finished', run }, '*')
