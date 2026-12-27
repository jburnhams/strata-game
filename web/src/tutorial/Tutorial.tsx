import { SkipForward } from 'lucide-react'
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button, useClips, useSayOnShow, useSpeaking } from 'strata-react'
import { type Mood, Pip } from './Pip'

export type Step = {
  /** What Pip says, on the screen and aloud. Put it in the game's lines, so it has its clip. */
  readonly say: string
  /** What Pip points at: the `data-teach` of something on the page. */
  readonly at: string
  /** The place in it, as shares of its width and height. To one side when there is none, so its name can be read. */
  readonly spot?: () => readonly [left: number, top: number] | null
  readonly mood?: Mood
  /** The player is to press it. Pip says so again now and then, and goes on as soon as it is `over`. */
  readonly todo?: boolean
  /** False until the player has done it, or while the game is still busy, so Pip waits to go on. */
  readonly over?: boolean
}

/** Milliseconds before Pip says again what to do. */
export const REMIND = 12_000

/** Long enough to read what Pip says, or to look at it where no voice is on. */
export const timeFor = (say: string) => 1000 + say.split(' ').length * 300

/** The words of one step, said as they appear, and again now and then if they ask for something. */
function Says({ say, muted, todo }: { say: string; muted: boolean; todo: boolean }) {
  useSayOnShow(say, { muted })
  const clips = useClips()
  const again = useEffectEvent(() => !muted && clips.say(say))
  useEffect(() => {
    if (!todo) return
    const timer = setInterval(() => again(), REMIND)
    return () => clearInterval(timer)
  }, [todo])
  return (
    <p role="status" className="pip-says type-heading flex-1">
      {say}
    </p>
  )
}

type TutorialProps = {
  /** Given afresh at each render, so `over` is about the game as it is now. */
  steps: readonly Step[]
  /** Where the things to point at are. */
  within: RefObject<HTMLElement | null>
  muted: boolean
  /** Told what the player is to press now, by its `data-teach`, or null while Pip only talks. */
  onAsk?: (what: string | null) => void
  /** After the last step, or when it is skipped. */
  onEnd: () => void
}

/**
 * Pip guides the player through a game, who does each thing themselves. The game passes what to say and point at, and draws
 * this where its own instructions go. While it is on, only what `onAsk` last named should work.
 */
export function Tutorial({ steps, within, muted, onAsk, onEnd }: TutorialProps) {
  const [number, setNumber] = useState(0)
  const [read, setRead] = useState(false)
  const [tip, setTip] = useState({ x: 0, y: 0, aside: false })
  const words = useRef<HTMLDivElement>(null)
  const speaking = useSpeaking()
  const { say, at, spot, mood, todo = false, over = true } = steps[number]!

  const thing = useEffectEvent(() => within.current!.querySelector(`[data-teach="${at}"]`)!)
  const point = useEffectEvent(() => {
    const { left, top, width, height } = thing().getBoundingClientRect()
    const [along, down] = spot?.() ?? [0.75, 0.6]
    const y = top + height * down
    // Over the words, the hand comes in from the side, so as not to cover them.
    setTip({ x: left + width * along, y, aside: y < words.current!.getBoundingClientRect().top })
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

  const asks = useEffectEvent(() => onAsk?.(todo ? at : null))
  useEffect(() => {
    asks()
    const timer = setTimeout(() => setRead(true), timeFor(say))
    return () => clearTimeout(timer)
  }, [number, say])

  const goOn = useEffectEvent(() => {
    if (number === steps.length - 1) return onEnd()
    setNumber(number + 1)
    setRead(false)
  })
  const ready = over && (todo || (read && !speaking))
  useEffect(() => {
    if (ready) goOn()
  }, [ready, number])

  return (
    <>
      <div
        ref={words}
        className="flex min-h-18 items-center gap-3 rounded-surface border-2 border-[#1c1917] bg-[#fff3c4] px-3 py-2 text-[#1c1917]"
      >
        <Says key={number} say={say} muted={muted} todo={todo} />
        <Button variant="outline" onClick={onEnd}>
          Skip
          <SkipForward aria-hidden />
        </Button>
      </div>
      <Pip {...tip} mood={todo ? 'tap' : mood} />
    </>
  )
}
