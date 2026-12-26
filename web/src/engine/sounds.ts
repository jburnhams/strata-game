import { useCallback, useEffect, useRef } from 'react'

export type Sounds<Name extends string> = {
  /** Plays a sound once. One that did not load is silence, never a broken game. */
  readonly play: (name: Name) => void
  readonly close: () => void
}

/** Loads short sounds ahead of time. A browser keeps quiet until the player touches the page, so call `play` from a tap first. */
export function openSounds<Name extends string>(urls: Readonly<Record<Name, string>>): Sounds<Name> {
  if (typeof AudioContext === 'undefined') return { play: () => undefined, close: () => undefined }
  const context = new AudioContext()
  const loaded = new Map<string, AudioBuffer>()
  const load = async (name: string, url: string) => {
    const answer = await fetch(url)
    if (answer.ok) loaded.set(name, await context.decodeAudioData(await answer.arrayBuffer()))
  }
  for (const [name, url] of Object.entries<string>(urls)) load(name, url).catch(() => undefined)
  return {
    play: name => {
      context.resume().catch(() => undefined) // refused until the page is touched, and after closing
      const buffer = loaded.get(name)
      if (!buffer) return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.start()
    },
    close: () => void context.close().catch(() => undefined),
  }
}

/** Sounds for as long as a screen is open. Pass `urls` from outside the component, so they do not load again. */
export function useSounds<Name extends string>(urls: () => Readonly<Record<Name, string>>, muted: boolean): (name: Name) => void {
  const sounds = useRef<Sounds<Name> | null>(null)
  useEffect(() => {
    const opened = openSounds(urls())
    sounds.current = opened
    return () => {
      sounds.current = null
      opened.close()
    }
  }, [urls])
  return useCallback(
    name => {
      if (!muted) sounds.current?.play(name)
    },
    [muted],
  )
}
