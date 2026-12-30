// The shelf of games, shared by the app at home and the static edition. Under a mouse (or the keyboard) a game grows,
// and its picture gives way to the game being played.
import { type ReactNode, useRef, useState } from 'react'
import { Link } from 'react-router'

export function ShelfGrid({ children }: { children: ReactNode }) {
  return <ul className="grid gap-4 sm:grid-cols-2">{children}</ul>
}

type ShelfCardProps = {
  /** Where pressing the picture goes; nowhere while the game cannot be started. */
  readonly to?: string
  readonly picture: string
  readonly video: string
  /** Shown when there is no picture to be had. */
  readonly spare?: string
  readonly summary: string
  readonly children: ReactNode
}

export function ShelfCard({ to, picture, video: clip, spare, summary, children }: ShelfCardProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [missing, setMissing] = useState(false)
  const start = () => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    // A browser that will not play it keeps the still picture.
    void video.current!.play()?.catch(() => undefined)
  }
  const stop = () => {
    video.current!.pause()
    video.current!.currentTime = 0
    setPlaying(false)
  }
  const art = (
    <>
      {missing ? (
        spare && <img src={spare} alt="" className="absolute inset-0 m-auto size-24 object-contain" />
      ) : (
        <img
          src={picture}
          alt=""
          width={1200}
          height={630}
          onError={() => setMissing(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {/* Not fetched until asked for, and shown only once it is moving, so there is never an empty frame. */}
      <video
        ref={video}
        src={clip}
        preload="none"
        muted
        loop
        playsInline
        onPlaying={() => setPlaying(true)}
        className={`absolute inset-0 size-full object-cover ${playing ? '' : 'invisible'}`}
      />
    </>
  )
  const frame = 'relative block aspect-[40/21] w-full'
  return (
    <li
      className="relative grid content-start gap-3 overflow-hidden rounded-surface border border-border bg-card pb-3 motion-safe:transition-transform motion-safe:duration-300 motion-safe:focus-within:z-10 motion-safe:focus-within:scale-105 motion-safe:hover:z-10 motion-safe:hover:scale-110"
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
    >
      {to ? (
        <Link to={to} tabIndex={-1} aria-hidden className={frame}>
          {art}
        </Link>
      ) : (
        <div aria-hidden className={frame}>
          {art}
        </div>
      )}
      <div className="grid gap-2 px-3">
        <p className="type-body">{summary}</p>
        {children}
      </div>
    </li>
  )
}
