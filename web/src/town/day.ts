// Pure lighting and sky calculation for any minute of the day (0..1439).
// Because every value depends only on `minutes`, winding the clock backwards reproduces the exact same light.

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
  readonly lampGlow: number
  readonly windowGlow: number
}

const DAY = 1440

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

function mixHex(a: string, b: string, t: number): string {
  const k = clamp01(t)
  const [ar, ag, ab] = parseHex(a)
  const [br, bg, bb] = parseHex(b)
  return toHex(mix(ar, br, k), mix(ag, bg, k), mix(ab, bb, k))
}

function phaseOf(m: number): DayPhase {
  if (m < 330 || m >= 1260) return 'night'
  if (m < 450) return 'dawn'
  if (m < 690) return 'morning'
  if (m < 870) return 'midday'
  if (m < 1050) return 'afternoon'
  return 'dusk'
}

/** Pure function mapping minutes since midnight to sky colour, sun/moon arc, lamp glow, and window glow. */
export function dayAt(rawMinutes: number): DayLight {
  const minutes = ((rawMinutes % DAY) + DAY) % DAY
  const phase = phaseOf(minutes)
  const isNight = phase === 'night'

  // Daylight runs 06:00 (360) to 20:00 (1200); overnight arcs a soft moon so shadows never snap away.
  if (minutes >= 360 && minutes <= 1200) {
    const f = (minutes - 360) / (1200 - 360)
    const angle = Math.PI * f
    const elevation = Math.sin(angle)
    const sunAt: readonly [number, number, number] = [
      Math.round(Math.cos(angle) * -42 * 100) / 100,
      Math.round((8 + elevation * 34) * 100) / 100,
      Math.round((-18 - elevation * 8) * 100) / 100,
    ]
    const low = clamp01(1 - elevation * 2.2)
    const skyBase =
      minutes < 780 ? mixHex('#f5b988', '#89c7eb', clamp01(elevation * 1.4)) : mixHex('#e98e62', '#89c7eb', clamp01(elevation * 1.4))
    const skyHex = mixHex('#1d2a48', skyBase, clamp01(elevation * 3.5 + 0.15))
    const sunColour = mixHex('#fff7e6', '#ffaa66', low)
    const skyColour = mixHex('#dceeff', '#ffcf9e', low * 0.65)
    const lampGlow = clamp01((0.28 - elevation) / 0.28)
    const windowGlow = clamp01((0.35 - elevation) / 0.35)
    return {
      minutes,
      phase,
      isNight,
      skyHex,
      sunAt,
      sunIntensity: Math.round((1.1 + elevation * 1.8) * 100) / 100,
      sunColour,
      skyColour,
      skyIntensity: Math.round((0.5 + elevation * 0.55) * 100) / 100,
      lampGlow: Math.round(lampGlow * 100) / 100,
      windowGlow: Math.round(windowGlow * 100) / 100,
    }
  }

  // Night arc (20:00 -> 06:00).
  const nightSpan = 600
  const nightMin = minutes > 1200 ? minutes - 1200 : minutes + 240
  const angle = Math.PI * (nightMin / nightSpan)
  const lift = Math.sin(angle)
  return {
    minutes,
    phase,
    isNight,
    skyHex: mixHex('#101933', '#1f2e52', lift),
    sunAt: [Math.round(Math.cos(angle) * 32 * 100) / 100, Math.round((10 + lift * 22) * 100) / 100, -18],
    sunIntensity: Math.round((0.65 + lift * 0.35) * 100) / 100,
    sunColour: '#b8d0ff',
    skyColour: '#445c8a',
    skyIntensity: 0.48,
    lampGlow: 1,
    windowGlow: minutes >= 330 && minutes < 360 ? 0.7 : 0.9,
  }
}
