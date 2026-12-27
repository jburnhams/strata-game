import { SkipForward } from 'lucide-react'
import { type RefObject, useEffect, useEffectEvent, useState } from 'react'
import { Button, useSayOnShow, useSpeaking } from 'strata-react'
import { type Mood, Pip } from './Pip'

export type Step = {
  /** What Pip says, on the screen and aloud. Put it in the game's lines, so it has its clip. */
  readonly say: string
  /** What Pip points at: the `data-teach` of something on the page. */
  readonly at: string
  /** The place in it, as shares of its width and height. To one side when there is none, so its name can be read. */
  readonly spot?: () => readonly [left: number, top: number] | null
  /** What Pip does on getting there, such as pressing it. */
  readonly act?: () => void
  readonly mood?: Mood
  /** False while the game is still busy, so Pip waits to go on. */
  readonly over?: boolean
}

/** Milliseconds for Pip to get somewhere before pressing it. */
export const REACH = 1000

/** Long enough to read what Pip says, or to look at it where no voice is on. */
export const timeFor = (say: string) => REACH + say.split(' ').length * 300

/** The words of one step, said as they appear. */
function Says({ say, muted }: { say: string; muted: boolean }) {
  useSayOnShow(say, { muted })
  return (
    <p role="status" className="pip-says type-heading flex-1">
      {say}
    </p>
  )
}

type TutorialProps = {
  /** Given afresh at each render, so `act` and `over` are about the game as it is now. */
  steps: readonly Step[]
  /** Where the things to point at are. */
  within: RefObject<HTMLElement | null>
  muted: boolean
  /** After the last step, or when it is skipped. */
  onEnd: () => void
}

/**
 * Pip plays the game while the player watches. The game passes what to say, point at and do, and draws this where its own
 * instructions go. While it is on, make the controls `inert`: Pip calls `act` itself and nothing on the page is clicked.
 */
export function Tutorial({ steps, within, muted, onEnd }: TutorialProps) {
  const [number, setNumber] = useState(0)
  const [reached, setReached] = useState(false)
  const [read, setRead] = useState(false)
  const [tip, setTip] = useState({ x: 0, y: 0 })
  const speaking = useSpeaking()
  const { say, at, spot, act, mood, over = true } = steps[number]!

  const thing = useEffectEvent(() => within.current!.querySelector(`[data-teach="${at}"]`)!)
  const point = useEffectEvent(() => {
    const { left, top, width, height } = thing().getBoundingClientRect()
    const [along, down] = spot?.() ?? [0.75, 0.6]
    setTip({ x: left + width * along, y: top + height * down })
  })
  useEffect(() => {
    thing().scrollIntoView({ block: 'nearest' })
    point()
  }, [number])
  useEffect(() => {
    const again = () => point()
    window.addEventListener('resize', again)
    window.addEventListener('scroll', again, true)
    return () => {
      window.removeEventListener('resize', again)
      window.removeEventListener('scroll', again, true)
    }
  }, [])

  const reach = useEffectEvent(() => {
    setReached(true)
    act?.()
  })
  useEffect(() => {
    const timers = [setTimeout(() => reach(), REACH), setTimeout(() => setRead(true), timeFor(say))]
    return () => timers.forEach(clearTimeout)
  }, [number, say])

  const goOn = useEffectEvent(() => {
    if (number === steps.length - 1) return onEnd()
    setNumber(number + 1)
    setReached(false)
    setRead(false)
  })
  const ready = read && over && !speaking
  useEffect(() => {
    if (ready) goOn()
  }, [ready])

  return (
    <>
      <div className="flex min-h-18 items-center gap-3 rounded-surface border-2 border-[#1c1917] bg-[#fff3c4] px-3 py-2 text-[#1c1917]">
        <Says key={number} say={say} muted={muted} />
        <Button variant="outline" onClick={onEnd}>
          Skip
          <SkipForward aria-hidden />
        </Button>
      </div>
      <Pip {...tip} mood={act && reached ? 'tap' : mood} />
    </>
  )
}
