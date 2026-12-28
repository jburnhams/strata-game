// The title screen of a chapter goes on by itself: it is read out, then three, two, one.
import { useEffect, useEffectEvent, useState } from 'react'
import { useUnlessPressed } from '../runs/useUnlessPressed'

/** Milliseconds a letter takes to be said, or a little more, so the count does not start over the voice. */
const PER_LETTER = 70

/** Counts 3, 2, 1 once `says` has had time to be heard, and then calls `onEnd`. Gives the number to show, or null before the
 * count and after someone has pressed something, who then goes on when they like. */
export function useCountdown(says: string, onEnd: () => void): number | null {
  const [left, setLeft] = useState<number | null>(null)
  const [stopped, setStopped] = useState(false)
  const end = useEffectEvent(onEnd)
  useUnlessPressed(!stopped, () => setStopped(true))
  useEffect(() => {
    if (stopped || left === 0) return
    const timer = setTimeout(
      () => {
        if (left === 1) end()
        setLeft(left === null ? 3 : left - 1)
      },
      left === null ? says.length * PER_LETTER : 1000,
    )
    return () => clearTimeout(timer)
  }, [says, left, stopped])
  return stopped || left === 0 ? null : left
}
