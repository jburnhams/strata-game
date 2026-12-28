import type { ReactNode } from 'react'
import { ClipsProvider } from 'strata-react'
import { api } from '../api'
import { bundled, STATIC } from '../publish'
import { listening } from './unlisted'

/** The static edition's clips, all made before it was published. */
const published = async (): Promise<Record<string, string>> => {
  const answer = await fetch(bundled('speech.json'))
  if (!answer.ok) return {} // the browser's voice says every line
  const files = (await answer.json()) as Record<string, string>
  return Object.fromEntries(Object.entries(files).map(([line, file]) => [line, bundled(file)]))
}

type NarrationProps = {
  /** The game's slug. */
  game: string
  /** Every line it can say, whole, as it is on the screen. Each is one clip. */
  lines: readonly string[]
  /** Optional phrase chunks trimmed tighter at the edges so stitched sentences flow naturally. */
  parts?: readonly string[]
  /** Optional splitter handed to `ClipsProvider` for stitching phrase chunks. */
  split?: (text: string) => string[]
  children: ReactNode
}

/**
 * Gives a game Flashtap's voice. The server makes the clip of each new line once (`src/strata_game/speech.py`); until it
 * has, and for a line that is not in `lines` or `parts`, the browser's voice says it.
 */
export function Narration({ game, lines, parts, split, children }: NarrationProps) {
  const load = async () =>
    STATIC ? published() : (await api.post('/api/speech', { json: { lines: [...lines], parts: parts ? [...parts] : [] } })).clips
  return (
    <ClipsProvider lang="en-GB" queryKey={['speech', game]} load={load} split={listening(game, lines, parts, split)}>
      {children}
    </ClipsProvider>
  )
}
