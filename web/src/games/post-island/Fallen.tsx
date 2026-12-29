import type { SVGProps } from 'react'

/**
 * Tuppence fallen over on their back, wheels in the air: the picture for "Bump!". Drawn here and not a wall, because
 * what they bump into is rarely one. Colours are those of the model on the island, so it reads as the same robot.
 */
export function Fallen(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="#1c1917" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {/* The ground and the knock are in the button's own colour, to show on light and dark. */}
      <path d="M3 43h42M11 14l-4-4M15 11l-1-6M8 20l-5-1" stroke="currentColor" strokeWidth={3} />
      <rect x="9" y="35" width="16" height="7" rx="2" fill="#b0713a" />
      <path d="m27 21 4-9M35 26l6-6" stroke="currentColor" strokeWidth={3} />
      <circle cx="32" cy="9" r="5" fill="#57534e" />
      <circle cx="41" cy="18" r="4.5" fill="#57534e" />
      <circle cx="23" cy="29" r="12" fill="#1fa39a" />
      <circle cx="17" cy="23" r="4" fill="#fff3b0" />
      <circle cx="26" cy="21" r="4" fill="#fff3b0" />
      <path d="m15.5 21.5 3 3m0-3-3 3M24.5 19.5l3 3m0-3-3 3" strokeWidth={1.6} />
      <circle cx="30" cy="35" r="4" fill="#f2c230" />
    </svg>
  )
}
