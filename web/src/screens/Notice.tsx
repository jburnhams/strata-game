import type { ReactNode } from 'react'
import { FLOATING } from './immersive'

/** Something went wrong, said below the controls and clear of what is played with, with what to do about it. */
export function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div
      className={`${FLOATING} absolute inset-x-3 top-16 z-30 mx-auto flex w-fit flex-wrap items-center justify-center gap-3 px-4 py-2`}
      onPointerDown={event => event.stopPropagation()}
    >
      <p role="alert">{text}</p>
      {children}
    </div>
  )
}
