// Physically grounded lighting and sky state for any minute of the day and UK location/season.
// Pure function: winding the clock backwards reproduces exact sun/moon positions, starfield, and light.

import { SKY_PRESETS, type SkyLocation, type SkySnapshot, skyAt, smoothstep } from './astronomy'

export type DayPhase = 'night' | 'dawn' | 'morning' | 'midday' | 'afternoon' | 'dusk'

export type DayLight = {
  readonly minutes: number
  readonly phase: DayPhase
  readonly isNight: boolean
  readonly skyHex: string
  readonly sunAt: readonly [number, number, number]
  readonly sunIntensity: number
  readonly sunColour: string
  readonly skyColour: string
  readonly skyIntensity: number
  readonly groundColour: string
  readonly lampGlow: number
  readonly windowGlow: number
  readonly directSource: 'sun' | 'moon' | 'none'
  readonly sky: SkySnapshot
}

const DAY = 1440
const LIGHT_RADIUS = 55

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function parseHex(hex: string): readonly [number, number, number] {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)]
}

function toHex(r: number, g: number, b: number): string {
  const part = (n: number) =>
    Math.round(Math.max(0, Math.min(255, n)))
      .toString(16)
      .padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

export function mixHex(a: string, b: string, t: number): string {
  const k = clamp01(t)
  const [ar, ag, ab] = parseHex(a)
  const [br, bg, bb] = parseHex(b)
  return toHex(mix(ar, br, k), mix(ag, bg, k), mix(ab, bb, k))
}

const round2 = (v: number) => Math.round(v * 100) / 100

function phaseOf(minutes: number, sunAltDeg: number): DayPhase {
  if (sunAltDeg < -6) return 'night'
  if (sunAltDeg < 8) return minutes < 780 ? 'dawn' : 'dusk'
  if (minutes < 690) return 'morning'
  if (minutes < 870) return 'midday'
  return 'afternoon'
}

/** Floor elevation slightly so grazing directional shadow maps stay stable while intensity ramps down to 0. */
function clampedLightPos(direction: readonly [number, number, number], minSinAlt: number): readonly [number, number, number] {
  const [dx, dy, dz] = direction
  const y = Math.max(dy, minSinAlt)
  const len = Math.hypot(dx, y, dz)
  return [round2((dx / len) * LIGHT_RADIUS), round2((y / len) * LIGHT_RADIUS), round2((dz / len) * LIGHT_RADIUS)]
}

/** Compute physically grounded sky, Sun/Moon/zero-shadow light source, lamp glow, and window glow. */
export function dayAt(rawMinutes: number, location: SkyLocation = SKY_PRESETS.spring): DayLight {
  const minutes = ((rawMinutes % DAY) + DAY) % DAY
  const sky = skyAt(minutes, location)
  const sunAlt = sky.sun.altitudeDeg
  const moonAlt = sky.moon.altitudeDeg
  const phase = phaseOf(minutes, sunAlt)
  const isNight = phase === 'night'

  // Atmospheric zenith/clear colour tracks actual solar elevation rather than fixed clock hours.
  const nightSky = mixHex('#070b18', '#111c36', moonAlt > 0 ? smoothstep(0, 35, moonAlt) * sky.moon.illuminatedFraction : 0)
  const twilightSky = mixHex('#1e2a50', minutes < 780 ? '#b87663' : '#b25e50', smoothstep(-10, -1, sunAlt) * 0.65)
  const daySky = mixHex('#d98d60', '#79b8e6', smoothstep(0, 26, sunAlt))
  const skyHex =
    sunAlt < -1 ? mixHex(nightSky, twilightSky, smoothstep(-14, -1, sunAlt)) : mixHex(twilightSky, daySky, smoothstep(-1, 10, sunAlt))

  // Sun active when above refraction horizon (-0.83°); Moon active only at night when actually above 0°; otherwise ZERO directional shadows.
  let directSource: 'sun' | 'moon' | 'none' = 'none'
  let sunAt: readonly [number, number, number] = [0, LIGHT_RADIUS, 0]
  let sunIntensity = 0
  let sunColour = '#fff5e2'

  if (sunAlt > -0.83) {
    directSource = 'sun'
    sunAt = clampedLightPos(sky.sun.direction, Math.sin((3.5 * Math.PI) / 180))
    const riseFade = smoothstep(-0.83, 6, sunAlt)
    const highBoost = smoothstep(6, 42, sunAlt)
    sunIntensity = round2(riseFade * (1.25 + highBoost * 1.45))
    sunColour = mixHex('#ff6b2b', mixHex('#ffbe70', '#fff5e2', smoothstep(8, 28, sunAlt)), smoothstep(-0.83, 14, sunAlt))
  } else if (moonAlt > 0 && sky.moon.illuminatedFraction > 0.05) {
    directSource = 'moon'
    sunAt = clampedLightPos(sky.moon.direction, Math.sin((4 * Math.PI) / 180))
    const moonLift = smoothstep(0, 18, moonAlt)
    const darkFactor = smoothstep(-0.83, -6, sunAlt)
    sunIntensity = round2(0.34 * sky.moon.illuminatedFraction * moonLift * darkFactor)
    sunColour = mixHex('#d8c8b8', '#b4cdff', smoothstep(0, 12, moonAlt))
  }

  // Ambient hemispheric fill: dark starry indigo at night, gentle warm peach at twilight, crisp sky-blue + meadow bounce in daytime.
  const twilightFill = mixHex('#1c2c52', minutes < 780 ? '#b0867a' : '#a86e68', smoothstep(-10, 0, sunAlt))
  const dayFill = mixHex('#e8c7ab', '#c4e0ff', smoothstep(2, 24, sunAlt))
  const skyColour = sunAlt < 0 ? twilightFill : mixHex(twilightFill, dayFill, smoothstep(0, 8, sunAlt))
  const moonAmbient = moonAlt > 0 ? smoothstep(0, 30, moonAlt) * sky.moon.illuminatedFraction * 0.14 : 0
  const skyIntensity = round2(
    sunAlt < -6
      ? 0.16 + moonAmbient
      : sunAlt < 0
        ? mix(0.16 + moonAmbient, 0.42, smoothstep(-6, 0, sunAlt))
        : mix(0.42, 0.92, smoothstep(0, 30, sunAlt)),
  )
  const groundColour =
    sunAlt < -4
      ? '#080c18'
      : sunAlt < 6
        ? mixHex('#080c18', '#524034', smoothstep(-4, 6, sunAlt))
        : mixHex('#524034', '#4d5c38', smoothstep(6, 22, sunAlt))

  const lampGlow = round2(1 - smoothstep(-4, 3, sunAlt))
  const windowGlow = round2(1 - smoothstep(-2, 7, sunAlt))

  return {
    minutes,
    phase,
    isNight,
    skyHex,
    sunAt,
    sunIntensity,
    sunColour,
    skyColour,
    skyIntensity,
    groundColour,
    lampGlow,
    windowGlow,
    directSource,
    sky,
  }
}
