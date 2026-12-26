import type { ReactNode } from 'react'
import { ClipsProvider } from 'strata-react'
import { api } from '../api'

type NarrationProps = {
  /** The game's slug. */
  game: string
  /** Every line it can say, whole, as it is on the screen. Each is one clip. */
  lines: readonly string[]
  children: ReactNode
}

/**
 * Gives a game Flashtap's voice. The server makes the clip of each new line once (`src/strata_game/speech.py`); until it
 * has, and for a line that is not in `lines`, the browser's voice says it.
 */
export function Narration({ game, lines, children }: NarrationProps) {
  const load = async () => (await api.post('/api/speech', { json: { lines: [...lines] } })).clips
  return (
    <ClipsProvider lang="en-GB" queryKey={['speech', game]} load={load}>
      {children}
    </ClipsProvider>
  )
}
