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

const round2 = (v: number) => Math.round(v * 100) / 100

function blendLight(a: DayLight, b: DayLight, t: number, minutes: number, phase: DayPhase): DayLight {
  const k = clamp01(t)
  return {
    minutes,
    phase,
    isNight: phase === 'night',
    skyHex: mixHex(a.skyHex, b.skyHex, k),
    sunAt: [round2(mix(a.sunAt[0], b.sunAt[0], k)), round2(mix(a.sunAt[1], b.sunAt[1], k)), round2(mix(a.sunAt[2], b.sunAt[2], k))],
    sunIntensity: round2(mix(a.sunIntensity, b.sunIntensity, k)),
    sunColour: mixHex(a.sunColour, b.sunColour, k),
    skyColour: mixHex(a.skyColour, b.skyColour, k),
    skyIntensity: round2(mix(a.skyIntensity, b.skyIntensity, k)),
    lampGlow: round2(mix(a.lampGlow, b.lampGlow, k)),
    windowGlow: round2(mix(a.windowGlow, b.windowGlow, k)),
  }
}

function dayArc(minutes: number, phase: DayPhase): DayLight {
  const f = clamp01((minutes - 360) / (1200 - 360))
  const angle = Math.PI * f
  const elevation = Math.sin(angle)
  const low = clamp01(1 - elevation * 2.2)
  const skyBase =
    minutes < 780 ? mixHex('#f5b988', '#89c7eb', clamp01(elevation * 1.4)) : mixHex('#e98e62', '#89c7eb', clamp01(elevation * 1.4))
  return {
    minutes,
    phase,
    isNight: phase === 'night',
    skyHex: mixHex('#1d2a48', skyBase, clamp01(elevation * 3.5 + 0.15)),
    sunAt: [round2(Math.cos(angle) * -42), round2(8 + elevation * 34), round2(-18 - elevation * 8)],
    sunIntensity: round2(1.1 + elevation * 1.8),
    sunColour: mixHex('#fff7e6', '#ffaa66', low),
    skyColour: mixHex('#dceeff', '#ffcf9e', low * 0.65),
    skyIntensity: round2(0.5 + elevation * 0.55),
    lampGlow: round2(clamp01((0.28 - elevation) / 0.28)),
    windowGlow: round2(clamp01((0.35 - elevation) / 0.35)),
  }
}

function nightArc(minutes: number, phase: DayPhase): DayLight {
  const nightSpan = 600
  const nightMin = minutes >= 1185 ? minutes - 1200 : minutes >= 360 ? 600 : minutes + 240
  const angle = Math.PI * clamp01(nightMin / nightSpan)
  const lift = Math.sin(angle)
  return {
    minutes,
    phase,
    isNight: phase === 'night',
    skyHex: mixHex('#101933', '#1f2e52', lift),
    sunAt: [round2(Math.cos(angle) * 32), round2(10 + lift * 22), -18],
    sunIntensity: round2(0.65 + lift * 0.35),
    sunColour: '#b8d0ff',
    skyColour: '#445c8a',
    skyIntensity: 0.48,
    lampGlow: 1,
    windowGlow: minutes >= 330 && minutes < 360 ? 0.7 : 0.9,
  }
}

/** Pure function mapping minutes since midnight to sky colour, sun/moon arc, lamp glow, and window glow. */
export function dayAt(rawMinutes: number): DayLight {
  const minutes = ((rawMinutes % DAY) + DAY) % DAY
  const phase = phaseOf(minutes)
  // Smooth 30-minute twilight blends across sunrise (06:00) and sunset (20:00) so lighting never snaps.
  if (minutes >= 345 && minutes <= 375) {
    return blendLight(nightArc(minutes, phase), dayArc(minutes, phase), (minutes - 345) / 30, minutes, phase)
  }
  if (minutes >= 1185 && minutes <= 1215) {
    return blendLight(dayArc(minutes, phase), nightArc(minutes, phase), (minutes - 1185) / 30, minutes, phase)
  }
  return minutes > 375 && minutes < 1185 ? dayArc(minutes, phase) : nightArc(minutes, phase)
}
