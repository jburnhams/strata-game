import type { Ref } from 'react'
import { type Level, type Spot, isOpen } from './rules'

type Props = {
  level: Level
  hero: Spot
  unlocked?: boolean
  /** The hero's spot on the map, for a game to move every frame between the cells React knows of. */
  dot?: Ref<SVGCircleElement>
}

/** The little map in the corner: the hedges, the mud, the treasure and where the hero is. */
export function MiniMap({ level, hero, unlocked = false, dot }: Props) {
  const side = level.grid.length
  return (
    <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label="Map" className="size-28 rounded-control bg-card shadow-md">
      {level.grid.flatMap((row, y) =>
        Array.from(row).map((_, x) =>
          isOpen(level.grid, { x, y }) ? null : <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" fill="#2e7d32" />,
        ),
      )}
      {level.traps.map(({ x, y }) => (
        <circle key={`${x},${y}`} cx={x + 0.5} cy={y + 0.5} r="0.45" fill="#6d4c41" />
      ))}
      {!unlocked && level.gate && <rect data-testid="map-gate" x={level.gate.x} y={level.gate.y} width="1" height="1" fill="#8d5524" />}
      {!unlocked && level.key && (
        <path data-testid="map-key" d={`M${level.key.x + 0.5} ${level.key.y} l0.4 0.5 l-0.4 0.5 l-0.4 -0.5 Z`} fill="#fdd835" />
      )}
      <rect x={level.treasure.x + 0.15} y={level.treasure.y + 0.2} width="0.7" height="0.6" fill="#ffb300" />
      <circle ref={dot} data-testid="map-hero" cx={hero.x + 0.5} cy={hero.y + 0.5} r="0.45" fill="#e53935" />
    </svg>
  )
}
