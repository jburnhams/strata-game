import type { ReactNode } from 'react'

/** Something that went wrong, at the foot of a game, with what can be done about it. */
export function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div
      className="absolute inset-x-3 bottom-2 mx-auto flex w-fit items-center gap-3 rounded-surface bg-card px-4 py-2"
      onPointerDown={event => event.stopPropagation()}
    >
      <p role="alert">{text}</p>
      {children}
    </div>
  )
}
