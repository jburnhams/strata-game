import { type PointerEvent, type ReactNode, type SyntheticEvent, useEffect, useRef } from 'react'
import { isSpeaking, useClips } from 'strata-react'

/** Milliseconds a mouse rests on a button before its name is said. */
export const LINGER = 500

/** What is said for a button, or null for one that is not named. */
export function spokenName(button: HTMLElement): string | null {
  const name = button.dataset.say ?? button.ariaLabel ?? button.textContent.trim()
  return !name || name.startsWith('Say: ') ? null : name // that one speaks for itself
}

type SayButtonsProps = { readonly muted: boolean; readonly children: ReactNode }

/**
 * Says the name of any button inside it when it is pressed, and when a mouse rests on it while nothing else is being said, for
 * players who cannot read yet. The name is its `data-say`, or else its label or its words; an empty `data-say` keeps it quiet.
 * Goes inside `Narration`, whose `lines` should have the names.
 */
export function SayButtons({ muted, children }: SayButtonsProps) {
  const clips = useClips()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const forget = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])

  const nameOf = (event: SyntheticEvent) => {
    const button = (event.target as Element).closest<HTMLElement>('button')
    return muted || !button ? null : spokenName(button)
  }
  const onClick = (event: SyntheticEvent) => {
    forget()
    const name = nameOf(event)
    if (name) clips.say(name)
  }
  const onPointerOver = (event: PointerEvent) => {
    forget()
    const name = event.pointerType === 'mouse' && nameOf(event)
    if (name) timer.current = setTimeout(() => !isSpeaking() && clips.say(name), LINGER)
  }
  // Caught on the way in, as a library button lets no press out.
  return (
    <div role="presentation" className="contents" onClickCapture={onClick} onPointerOver={onPointerOver} onPointerLeave={forget}>
      {children}
    </div>
  )
}
