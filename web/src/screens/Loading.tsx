// A game's picture and a bar while it gets ready, so that opening one is not an empty screen for as long as that takes.
import { useState } from 'react'
import { Meter } from 'strata-react'
import { cardUrl } from '../api'

/** `share` is how much has come, from 0 to 1. A game with no picture yet shows its name.
 * `inPage` where the game's page is round it, which has the heading. */
export function Loading({ slug, title, share, inPage = false }: { slug: string; title: string; share: number; inPage?: boolean }) {
  const [plain, setPlain] = useState(false)
  const percent = Math.round(100 * share)
  const Name = inPage ? 'p' : 'h1'
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-4">
      {plain ? (
        <Name className="type-title">{title}</Name>
      ) : (
        <img
          src={cardUrl(slug)}
          alt={title}
          width={1200}
          height={630}
          className="h-auto w-full max-w-2xl rounded-surface"
          onError={() => setPlain(true)}
        />
      )}
      <div className="w-full max-w-sm">
        <Meter label="Loading" value={percent} max={100} valueText={`${percent}%`} />
      </div>
    </div>
  )
}
