import { useEffect, useEffectEvent, useRef } from 'react'
import { useClips } from 'strata-react'

/** Says a line once, when it is shown. Give it a new `key` to say it again. */
export function Spoken({ text, muted }: { text: string; muted: boolean }) {
  const clips = useClips()
  const done = useRef(false)
  const speak = useEffectEvent(() => {
    if (done.current || !text || muted) return
    done.current = true
    clips.say(text)
  })
  useEffect(() => {
    if (clips.ready) speak()
  }, [clips.ready])
  return null
}
