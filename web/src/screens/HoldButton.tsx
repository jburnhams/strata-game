import type { ReactNode } from 'react'
import { HoldToConfirmButton } from 'strata-react/game'

/** A grown-up's button in a game: a tap does nothing, so that a child does not leave or change it by accident. */
export function HoldButton({ children, onHold }: { children: string; onHold: () => void }): ReactNode {
  return <HoldToConfirmButton label={children} holdingLabel="Hold…" holdMs={1000} onConfirm={onHold} size="sm" />
}
