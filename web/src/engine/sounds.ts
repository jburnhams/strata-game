import { useCallback, useEffect, useRef } from 'react'
import { etchFetch } from './etch-fetch'

export type PlaySound<Name extends string> = (name: Name, loud?: number, pitch?: number) => void
export type SoundSource = string | (() => Promise<readonly string[]>)

export type Sounds<Name extends string> = {
  /** Plays a sound once, at its own loudness and pitch unless told otherwise (1 is as it is, a pitch of 2 an octave up). One
   * that did not load is silence, never a broken game. When a source holds several clips, picks one without repeating the last. */
  readonly play: PlaySound<Name>
  readonly close: () => void
}

/** Loads short sounds ahead of time. A browser keeps quiet until the player touches the page, so call `play` from a tap first. */
export function openSounds<Name extends string>(urls: Readonly<Record<Name, SoundSource>>): Sounds<Name> {
  if (typeof AudioContext === 'undefined') return { play: () => undefined, close: () => undefined }
  const context = new AudioContext()
  const loaded = new Map<string, AudioBuffer[]>()
  const last = new Map<string, number>()
  const loadOne = async (name: string, url: string) => {
    const answer = await etchFetch(url)
    if (!answer.ok) return
    const buffer = await context.decodeAudioData(await answer.arrayBuffer())
    const list = loaded.get(name)
    if (list) list.push(buffer)
    else loaded.set(name, [buffer])
  }
  const loadSource = async (name: string, source: SoundSource) => {
    const list = typeof source === 'string' ? [source] : await source()
    await Promise.all(list.map(url => loadOne(name, url).catch(() => undefined)))
  }
  for (const [name, source] of Object.entries<SoundSource>(urls)) loadSource(name, source).catch(() => undefined)
  return {
    play: (name, loud = 1, pitch = 1) => {
      context.resume().catch(() => undefined) // refused until the page is touched, and after closing
      const list = loaded.get(name)
      if (!list) return
      let pick = 0
      if (list.length > 1) {
        pick = Math.floor(Math.random() * list.length)
        if (pick === last.get(name)) pick = (pick + 1) % list.length
        last.set(name, pick)
      }
      const source = context.createBufferSource()
      source.buffer = list[pick]!
      source.playbackRate.value = pitch
      const volume = context.createGain()
      volume.gain.value = loud
      source.connect(volume).connect(context.destination)
      source.start()
    },
    close: () => void context.close().catch(() => undefined),
  }
}

/** Sounds for as long as a screen is open. Pass `urls` from outside the component, so they do not load again. */
export function useSounds<Name extends string>(urls: () => Readonly<Record<Name, SoundSource>>, muted: boolean): PlaySound<Name> {
  const sounds = useRef<Sounds<Name> | null>(null)
  useEffect(() => {
    const opened = openSounds(urls())
    sounds.current = opened
    return () => {
      sounds.current = null
      opened.close()
    }
  }, [urls])
  // One function for as long as the screen is open, since a game may have given it to something that plays later on.
  const quiet = useRef(muted)
  quiet.current = muted
  return useCallback((name, loud, pitch) => {
    if (!quiet.current) sounds.current?.play(name, loud, pitch)
  }, [])
}
