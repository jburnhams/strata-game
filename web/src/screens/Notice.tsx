import type { ReactNode } from 'react'
import { FLOATING } from './immersive'

/** Something went wrong, said at the foot of the picture, with what to do about it. */
export function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div
      className={`${FLOATING} absolute inset-x-3 bottom-2 z-30 mx-auto flex w-fit items-center gap-3 px-4 py-2`}
      onPointerDown={event => event.stopPropagation()}
    >
      <p role="alert">{text}</p>
      {children}
    </div>
  )
}
