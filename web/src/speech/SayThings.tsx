import { type PointerEvent, type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { isSpeaking, useClips } from 'strata-react'
import { LINGER } from './SayButtons'

type SayThingsProps = {
  readonly muted: boolean
  /** What is being played now. When it changes, everything may be named again. */
  readonly of?: string | undefined
  /** Names a thing that is no button. */
  readonly tell?: Ref<(name: string) => void>
  readonly children: ReactNode
}

/**
 * Names the things in a picture for players who cannot read yet: any button inside it with a `data-say`, as a finger goes down
 * on it or when a mouse rests there. Unlike `SayButtons`, it suits things that are held or pressed again and again: it never
 * talks over what is being said, and does not name the same thing twice in a row. A button that speaks for itself when it is
 * pressed has `data-speaks`, and is only named under a resting mouse. Goes inside `Narration`, whose `lines` have the names.
 */
export function SayThings({ muted, of, tell, children }: SayThingsProps) {
  const clips = useClips()
  const last = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const forget = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    last.current = ''
  }, [of])

  const name = (thing: string) => {
    if (muted || thing === last.current || isSpeaking()) return
    last.current = thing
    clips.say(thing)
  }
  useImperativeHandle(tell, () => name)

  const under = ({ target }: PointerEvent) => (target as Element).closest<HTMLElement>('[data-say]')
  const onPointerDown = (event: PointerEvent) => {
    forget()
    const thing = under(event)
    if (thing && thing.dataset.speaks === undefined) name(thing.dataset.say!)
  }
  const onPointerOver = (event: PointerEvent) => {
    forget()
    const thing = event.pointerType === 'mouse' && under(event)
    if (thing) timer.current = setTimeout(() => name(thing.dataset.say!), LINGER)
  }
  return (
    <div
      role="presentation"
      className="contents"
      onPointerDownCapture={onPointerDown}
      onPointerOver={onPointerOver}
      onPointerLeave={forget}
    >
      {children}
    </div>
  )
}
