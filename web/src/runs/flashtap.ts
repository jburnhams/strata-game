// Flashtap opens a game in a frame, on a run it has made at a level it chose: `?run=12&from=flashtap`. Then `RunRound` has
// no choice of level and says when the run is over, as `usePlay` does for Potion Shop, and a game hides its own way out by
// asking `useFromFlashtap`, as Post Island does (The Silly Theatre does not yet). Flashtap reads the score from the server.
import { useSearchParam } from 'strata-react'
import { useRunParam } from './useRun'

/** False without a run: there would be nothing to play and no way out. */
export function useFromFlashtap(): boolean {
  const [from] = useSearchParam<string>('from', { default: '' })
  const [run] = useRunParam()
  return from === 'flashtap' && run !== ''
}

/** Tells the page this one is framed in that a run is over. It holds nothing private, so any page may hear it. */
export const tellFlashtap = (run: number) => window.parent.postMessage({ type: 'strata-game:finished', run }, '*')
