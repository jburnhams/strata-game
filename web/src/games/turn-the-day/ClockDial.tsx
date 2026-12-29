// Tactile SVG clock dial with geared hour & minute hands, drag snapping to `step`, AM/PM toggle, and Dot hints.
import { Moon, Sun } from 'lucide-react'
import { type PointerEvent, useRef } from 'react'
import { Button } from 'strata-react'
import type { VisualHint } from './help'
import { DAY, formatClock, HALF, jumpHour, stepTime, toggleHalf } from './rules'
import { stepName } from './words'

export type ClockDialProps = {
  readonly minutes: number
  readonly step: number
  readonly halves: boolean
  readonly disabled: boolean
  readonly visualHint: VisualHint
  readonly onChange: (minutes: number) => void
}

const CX = 120
const CY = 120
const RADIUS = 98

const wrapDay = (minutes: number) => ((minutes % DAY) + DAY) % DAY

const pointerDeg = (dx: number, dy: number) => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360

/** Move `base` to `targetHour` (0..11) by the shortest path across 12, preserving minutes. */
const moveToHour = (base: number, targetHour: number): number => {
  const curHour = Math.floor((base % HALF) / 60)
  let dHour = targetHour - curHour
  if (dHour > 6) dHour -= 12
  else if (dHour < -6) dHour += 12
  return wrapDay(base + dHour * 60)
}

/** Snap a click on the dial to the nearest valid time, crossing 12 o'clock into the next half when shortest. */
const snapClick = (deg: number, step: number, base: number): number => {
  if (step >= 60) return moveToHour(base, Math.round((deg / 360) * 12) % 12)
  const snapped = (Math.round(((deg / 360) * 60) / step) * step) % 60
  let diff = snapped - (base % 60)
  if (diff > 30) diff -= 60
  else if (diff < -30) diff += 60
  return wrapDay(base + diff)
}

/** Unsnapped continuous pointer time in the same revolution as `snapped`, so drags started between ticks reach adjacent ticks. */
const seedCont = (deg: number, snapped: number, step: number): number => {
  const period = step >= 60 ? HALF : 60
  const raw = (deg / 360) * period
  let diff = raw - (snapped % period)
  if (diff > period / 2) diff -= period
  else if (diff < -period / 2) diff += period
  return snapped + diff
}

/** Advance continuous minutes along a pointer drag so crossing 12 flips AM/PM automatically on every step size (including 30m and 60m). */
const dragStep = (prevDeg: number, nextDeg: number, cont: number, step: number): { cont: number; minutes: number } => {
  let dDeg = nextDeg - prevDeg
  if (dDeg > 180) dDeg -= 360
  else if (dDeg < -180) dDeg += 360
  const nextCont = cont + (dDeg / 360) * (step >= 60 ? HALF : 60)
  return { cont: nextCont, minutes: wrapDay(Math.round(nextCont / step) * step) }
}

export function ClockDial({ minutes, step, halves, disabled, visualHint, onChange }: ClockDialProps) {
  const drag = useRef<{ pointerId: number; deg: number; cont: number } | null>(null)

  const modDay = wrapDay(minutes)
  const minuteAngle = (modDay % 60) * 6
  const hourAngle = ((modDay % HALF) / HALF) * 360
  const isEvening = modDay >= HALF

  const degFromPointer = (ev: PointerEvent<SVGSVGElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect()
    const x = ((ev.clientX - rect.left) / rect.width) * 240
    const y = ((ev.clientY - rect.top) / rect.height) * 240
    return pointerDeg(x - CX, y - CY)
  }

  return (
    <div className="flex flex-col items-center gap-2 p-2">
      <div className="flex w-full items-center justify-between gap-2">
        <span className="type-heading tabular-nums" aria-live="polite" data-testid="clock-readout">
          {formatClock(modDay, halves)}
        </span>
        {halves && (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            aria-label={isEvening ? 'Evening (switch to morning)' : 'Morning (switch to evening)'}
            className={visualHint === 'sun_moon' ? 'ring-2 ring-primary' : ''}
            onClick={() => onChange(toggleHalf(modDay))}
          >
            {isEvening ? <Moon aria-hidden /> : <Sun aria-hidden />}
            {isEvening ? 'PM' : 'AM'}
          </Button>
        )}
      </div>

      <svg
        viewBox="0 0 240 240"
        className="w-[clamp(7rem,28dvh,14rem)] [@media(max-height:700px)]:w-24 max-w-full touch-none select-none"
        role="img"
        aria-label={`Clock showing ${formatClock(modDay, halves)}`}
        data-testid="clock-dial"
        onPointerDown={ev => {
          if (disabled || drag.current) return
          ev.currentTarget.setPointerCapture(ev.pointerId)
          const deg = degFromPointer(ev)
          const next = snapClick(deg, step, modDay)
          drag.current = { pointerId: ev.pointerId, deg, cont: seedCont(deg, next, step) }
          onChange(next)
        }}
        onPointerMove={ev => {
          if (!drag.current || ev.pointerId !== drag.current.pointerId || disabled) return
          const deg = degFromPointer(ev)
          const moved = dragStep(drag.current.deg, deg, drag.current.cont, step)
          drag.current = { pointerId: ev.pointerId, deg, cont: moved.cont }
          onChange(moved.minutes)
        }}
        onPointerUp={ev => {
          if (drag.current?.pointerId === ev.pointerId) drag.current = null
        }}
        onPointerCancel={ev => {
          if (drag.current?.pointerId === ev.pointerId) drag.current = null
        }}
        onLostPointerCapture={ev => {
          if (drag.current?.pointerId === ev.pointerId) drag.current = null
        }}
      >
        <circle cx={CX} cy={CY} r={RADIUS + 8} fill="var(--color-background)" stroke="var(--color-border)" strokeWidth="6" />
        {Array.from({ length: 12 }, (_, idx) => {
          const h = idx + 1
          const a = (h / 12) * Math.PI * 2 - Math.PI / 2
          const tx = CX + Math.cos(a) * 79
          const ty = CY + Math.sin(a) * 79
          const mx = CX + Math.cos(a) * 94
          const my = CY + Math.sin(a) * 94
          const x2 = CX + Math.cos(a) * 100
          const y2 = CY + Math.sin(a) * 100
          return (
            <g key={h}>
              <line x1={mx} y1={my} x2={x2} y2={y2} stroke="var(--color-muted-foreground)" strokeWidth="2.5" strokeLinecap="round" />
              <text
                x={tx}
                y={ty}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="15"
                fontWeight="700"
                fill="var(--color-foreground)"
                className="cursor-pointer"
                onPointerDown={ev => ev.stopPropagation()}
                onClick={ev => {
                  ev.stopPropagation()
                  if (disabled) return
                  onChange(moveToHour(modDay, h % 12))
                }}
              >
                {h}
              </text>
            </g>
          )
        })}

        {/* Geared short hour hand */}
        <g transform={`rotate(${hourAngle} ${CX} ${CY})`}>
          <line x1={CX} y1={CY + 8} x2={CX} y2={CY - 44} stroke="var(--color-foreground)" strokeWidth="8" strokeLinecap="round" />
          {visualHint === 'snail_hare' && (
            <text x={CX} y={CY - 54} textAnchor="middle" fontSize="14" aria-label="Hour hand">
              H
            </text>
          )}
        </g>

        {/* Long minute hand */}
        <g transform={`rotate(${minuteAngle} ${CX} ${CY})`}>
          <line x1={CX} y1={CY + 10} x2={CX} y2={CY - 62} stroke="var(--color-danger)" strokeWidth="5" strokeLinecap="round" />
          {visualHint === 'snail_hare' && (
            <text x={CX} y={CY - 72} textAnchor="middle" fontSize="14" fill="var(--color-danger)" aria-label="Minute hand">
              M
            </text>
          )}
        </g>

        <circle cx={CX} cy={CY} r="7" fill="var(--color-foreground)" />
      </svg>

      <div className="grid w-full grid-cols-2 gap-1.5 [@media(max-height:500px)]:grid-cols-4 [@media(max-height:500px)]:gap-0.5 [@media(max-height:500px)]:[&>button]:px-0">
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          data-say={stepName(step, false)}
          onClick={() => onChange(stepTime(modDay, -1, step))}
        >
          −{step}m
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          data-say={stepName(step, true)}
          onClick={() => onChange(stepTime(modDay, 1, step))}
        >
          +{step}m
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          data-say={stepName(60, false)}
          onClick={() => onChange(jumpHour(modDay, -1))}
        >
          −1h
        </Button>
        <Button size="sm" variant="outline" disabled={disabled} data-say={stepName(60, true)} onClick={() => onChange(jumpHour(modDay, 1))}>
          +1h
        </Button>
      </div>
    </div>
  )
}
