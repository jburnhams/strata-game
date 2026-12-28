import { type ReactNode, useEffect, useRef, useState } from 'react'
import { HoldToConfirmButton } from 'strata-react/game'

const HOLD = 1000
/** How long the words that say to hold stay up after a tap. */
const TOLD = 2500

/** A grown-up's button in a game: a tap does not do it, so that a child does not leave or change it by accident. A tap says to
 * hold, or it would seem that the button does nothing. */
export function HoldButton({ children, onHold }: { children: string; onHold: () => void }): ReactNode {
  const [tapped, setTapped] = useState(false)
  const down = useRef(0)
  useEffect(() => {
    if (!tapped) return
    const timer = setTimeout(() => setTapped(false), TOLD)
    return () => clearTimeout(timer)
  }, [tapped])
  return (
    <span
      className="contents"
      onPointerDownCapture={() => (down.current = performance.now())}
      onPointerUpCapture={() => setTapped(performance.now() - down.current < HOLD)}
    >
      <HoldToConfirmButton
        label={tapped ? `Hold for ${children.toLowerCase()}` : children}
        holdingLabel="Hold…"
        holdMs={HOLD}
        onConfirm={onHold}
        size="sm"
      />
    </span>
  )
}
