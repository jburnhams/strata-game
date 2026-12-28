// One game on the shelf. Under a mouse (or the keyboard) it grows, and its picture gives way to the game being played.
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { ButtonLink } from 'strata-react'
import { bundled } from '../publish'

type ShelfCardProps = { readonly slug: string; readonly title: string; readonly summary: string }

export function ShelfCard({ slug, title, summary }: ShelfCardProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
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
  return (
    <li
      className="relative grid gap-3 overflow-hidden rounded-surface border border-border bg-card pb-3 motion-safe:transition-transform motion-safe:duration-300 motion-safe:focus-within:z-10 motion-safe:focus-within:scale-105 motion-safe:hover:z-10 motion-safe:hover:scale-110"
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
    >
      <Link to={`/${slug}`} tabIndex={-1} aria-hidden className="relative block aspect-[40/21] w-full">
        <img src={bundled(`cards/${slug}.jpg`)} alt="" width={1200} height={630} className="absolute inset-0 size-full object-cover" />
        {/* Not fetched until asked for, and shown only once it is moving, so there is never an empty frame. */}
        <video
          ref={video}
          src={bundled(`cards/${slug}.mp4`)}
          preload="none"
          muted
          loop
          playsInline
          onPlaying={() => setPlaying(true)}
          className={`absolute inset-0 size-full object-cover ${playing ? '' : 'invisible'}`}
        />
      </Link>
      <div className="grid gap-2 px-3">
        <p className="type-body">{summary}</p>
        <ButtonLink to={`/${slug}`} variant="default">
          Play {title}
        </ButtonLink>
      </div>
    </li>
  )
}
