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
  const fading = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(fading.current), [])
  // One timer at a time, however many fingers there were.
  const fade = () => {
    clearTimeout(fading.current)
    fading.current = setTimeout(() => setTapped(false), TOLD)
  }
  return (
    <span
      className="contents"
      // The words stay put while a finger is down: a change of label under it would start the hold again.
      onPointerDownCapture={() => {
        clearTimeout(fading.current)
        down.current = performance.now()
      }}
      onPointerUpCapture={() => {
        setTapped(performance.now() - down.current < HOLD)
        fade()
      }}
      // A press the browser takes away (a scroll, say) ends with no lifting of the finger.
      onPointerCancelCapture={fade}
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
