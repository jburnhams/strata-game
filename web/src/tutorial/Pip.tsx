import './pip.css'

/** Waving hello, showing where to press, pleased, or just looking about. */
export type Mood = 'wave' | 'tap' | 'cheer'

/** Pip, a post office glove with a face: who shows how a game is played. The fingertip is at `x`, `y` on the screen. */
export function Pip({ x, y, aside, mood }: { x: number; y: number; aside: boolean; mood?: Mood }) {
  // Near the foot of the screen there is no room below, so the hand comes down from above, with its face still the right way up.
  const above = y > window.innerHeight - 110
  const turn = above ? 180 : aside ? -90 : 0
  return (
    <div
      aria-hidden
      data-testid="pip"
      className="pip pointer-events-none fixed start-0 top-0 z-50"
      style={{ translate: `${Math.round(x)}px ${Math.round(y)}px` }}
    >
      <div className="origin-top-left" style={{ rotate: `${turn}deg` }}>
        {mood === 'tap' && <span className="pip-ring absolute -start-8 -top-8 size-16 rounded-full border-4 border-[#ffb703] opacity-0" />}
        <svg
          viewBox="0 0 80 112"
          className="pip-glove absolute -start-[1.9rem] -top-1 h-28 w-20 drop-shadow-lg"
          data-mood={mood}
          fill="none"
          stroke="#1c1917"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            fill="#ffffff"
            d="M22 13a8 8 0 0 1 16 0v27a7 7 0 0 1 12-1 7 7 0 0 1 12 4 6.5 6.5 0 0 1 10 6v20c0 12-8 20-20 20H36C24 89 9 68 6 58a6.5 6.5 0 0 1 11-6l5 5z"
          />
          <path fill="#d64545" d="M27 87h38a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4V91a4 4 0 0 1 4-4z" />
          <path stroke="#ffffff" strokeWidth="4" d="M34 93l-4 10M46 93l-4 10M58 93l-4 10" />
          <g transform={`rotate(${-turn} 47.5 63)`}>
            <path fill="#1c1917" stroke="none" d="M36 58a3 4 0 1 0 6 0 3 4 0 1 0-6 0M53 58a3 4 0 1 0 6 0 3 4 0 1 0-6 0" />
            <path d="M42 68c3 5 9 5 12 0" />
            <path fill="#ffb3b3" stroke="none" d="M29 67a4 3 0 1 0 8 0 4 3 0 1 0-8 0M58 67a4 3 0 1 0 8 0 4 3 0 1 0-8 0" />
          </g>
        </svg>
      </div>
    </div>
  )
}
