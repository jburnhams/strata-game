// Pure astronomical ephemeris for real Sun, phased Moon, and northern-hemisphere stars at a fixed location and season.
// Uses left-handed ignifx coordinates: North = -Z (az 0°), East = -X (az 90°), South = +Z (az 180°), West = +X (az 270°).

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter'

export type SkyLocation = {
  readonly id: SeasonId
  readonly label: string
  readonly latitudeDeg: number
  readonly longitudeDeg: number
  readonly dayOfYear: number
  readonly utcOffsetHours: number
  /** Moon age in synodic days (0 = new, 7.4 = first quarter, 14.8 = full). 10.8 gives a waxing gibbous evening moon + dark starry pre-dawn. */
  readonly lunarAgeDays: number
}

export type SunPosition = {
  readonly altitudeDeg: number
  readonly azimuthDeg: number
  readonly direction: readonly [number, number, number]
  readonly sunriseMinutes: number
  readonly sunsetMinutes: number
}

export type MoonPosition = {
  readonly altitudeDeg: number
  readonly azimuthDeg: number
  readonly direction: readonly [number, number, number]
  readonly illuminatedFraction: number
  readonly phaseName: string
  /** Angle in radians (screen CCW from +X) pointing toward the Sun in sky projection. */
  readonly brightLimbAngleRad: number
  /** Visual contrast factor (0..1) combining horizon fade and daytime blue-sky scatter. */
  readonly visibility: number
}

export type StarSpec = {
  readonly name: string
  readonly raHours: number
  readonly decDeg: number
  readonly mag: number
  readonly colour: string
}

export type VisibleStar = {
  readonly name: string
  readonly altitudeDeg: number
  readonly azimuthDeg: number
  readonly mag: number
  readonly colour: string
  readonly brightness: number
}

export type SkySnapshot = {
  readonly location: SkyLocation
  readonly minutes: number
  readonly sun: SunPosition
  readonly moon: MoonPosition
  readonly stars: readonly VisibleStar[]
}

const DEG = Math.PI / 180
const RAD = 180 / Math.PI
const SYNODIC_DAYS = 29.53058867
const OBLIQUITY = 23.4397 * DEG

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const wrapDeg = (deg: number) => ((deg % 360) + 360) % 360

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export const SKY_PRESETS: Readonly<Record<SeasonId, SkyLocation>> = {
  spring: {
    id: 'spring',
    label: 'UK · Spring (15 Apr)',
    latitudeDeg: 51.5,
    longitudeDeg: 0.0,
    dayOfYear: 105,
    utcOffsetHours: 1,
    lunarAgeDays: 10.8,
  },
  summer: {
    id: 'summer',
    label: 'UK · Summer (21 Jun)',
    latitudeDeg: 51.5,
    longitudeDeg: 0.0,
    dayOfYear: 172,
    utcOffsetHours: 1,
    lunarAgeDays: 10.8,
  },
  autumn: {
    id: 'autumn',
    label: 'UK · Autumn (15 Oct)',
    latitudeDeg: 51.5,
    longitudeDeg: 0.0,
    dayOfYear: 288,
    utcOffsetHours: 1,
    lunarAgeDays: 10.8,
  },
  winter: {
    id: 'winter',
    label: 'UK · Winter (21 Dec)',
    latitudeDeg: 51.5,
    longitudeDeg: 0.0,
    dayOfYear: 355,
    utcOffsetHours: 0,
    lunarAgeDays: 10.8,
  },
}

/** Convert compass altitude/azimuth degrees to a unit vector in ignifx's left-handed world frame. */
export function altAzToUnit(altitudeDeg: number, azimuthDeg: number): readonly [number, number, number] {
  const alt = altitudeDeg * DEG
  const az = azimuthDeg * DEG
  const ca = Math.cos(alt)
  return [-Math.sin(az) * ca, Math.sin(alt), -Math.cos(az) * ca]
}

function equatorialToHorizontal(
  raHours: number,
  decDeg: number,
  lstDeg: number,
  latDeg: number,
): { altitudeDeg: number; azimuthDeg: number } {
  const ha = (lstDeg - raHours * 15) * DEG
  const dec = decDeg * DEG
  const lat = latDeg * DEG
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha)
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)))
  const y = -Math.sin(ha) * Math.cos(dec)
  const x = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha)
  return { altitudeDeg: alt * RAD, azimuthDeg: wrapDeg(Math.atan2(y, x) * RAD) }
}

/** Approximate solar declination, equation of time, and ecliptic longitude (NOAA/Spencer). */
function solarElements(dayOfYear: number, utcHours: number) {
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24)
  const eqTimeMin =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma))
  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  const sunEclLonRad =
    wrapDeg(280.46 + 0.9856474 * (dayOfYear - 1 + utcHours / 24) + 1.915 * Math.sin((dayOfYear - 4) * DEG * 0.9856)) * DEG
  return { eqTimeMin, declRad, sunEclLonRad }
}

function localSiderealDeg(dayOfYear: number, utcHours: number, longitudeDeg: number): number {
  // Days from J2000-aligned vernal reference (approx. 2026 epoch keeps seasonal stars authentic).
  const daysSinceJ2000 = 9496.5 + (dayOfYear - 1) + utcHours / 24
  return wrapDeg(280.46061837 + 360.98564736629 * daysSinceJ2000 + longitudeDeg)
}

function phaseNameFor(ageDays: number): string {
  const age = ((ageDays % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS
  if (age < 1.8 || age > SYNODIC_DAYS - 1.8) return 'New moon'
  if (age < 5.5) return 'Waxing crescent'
  if (age < 9.2) return 'First quarter'
  if (age < 12.9) return 'Waxing gibbous'
  if (age < 16.6) return 'Full moon'
  if (age < 20.3) return 'Waning gibbous'
  if (age < 24.0) return 'Last quarter'
  return 'Waning crescent'
}

/** Real sunrise and sunset in local clock minutes (0..1439) for `location` using the -0.833° refraction criterion. */
export function sunriseSunset(location: SkyLocation): { sunriseMinutes: number; sunsetMinutes: number } {
  const { eqTimeMin, declRad } = solarElements(location.dayOfYear, 12)
  const lat = location.latitudeDeg * DEG
  const cosHa = Math.cos(90.833 * DEG) / (Math.cos(lat) * Math.cos(declRad)) - Math.tan(lat) * Math.tan(declRad)
  const haDeg = Math.acos(Math.max(-1, Math.min(1, cosHa))) * RAD
  const solarNoonMin = 720 - 4 * location.longitudeDeg - eqTimeMin + location.utcOffsetHours * 60
  return {
    sunriseMinutes: Math.round(solarNoonMin - 4 * haDeg),
    sunsetMinutes: Math.round(solarNoonMin + 4 * haDeg),
  }
}

// ~110 bright real northern-hemisphere stars (J2000 RA hours, Dec deg, visual magnitude, B-V tint) covering
// Ursa Major (Plough), Cassiopeia, Orion, Leo, Cygnus, Summer Triangle, Gemini, Taurus, Auriga, and Polaris.
export const STAR_CATALOG: readonly StarSpec[] = [
  // Pole & Ursa Major (The Plough / Big Dipper)
  { name: 'Polaris', raHours: 2.53, decDeg: 89.26, mag: 1.98, colour: '#fff6de' },
  { name: 'Dubhe', raHours: 11.06, decDeg: 61.75, mag: 1.79, colour: '#ffd9ad' },
  { name: 'Merak', raHours: 11.03, decDeg: 56.38, mag: 2.37, colour: '#f2f6ff' },
  { name: 'Phecda', raHours: 11.9, decDeg: 53.69, mag: 2.44, colour: '#edf3ff' },
  { name: 'Megrez', raHours: 12.26, decDeg: 57.03, mag: 3.31, colour: '#f0f5ff' },
  { name: 'Alioth', raHours: 12.9, decDeg: 55.96, mag: 1.77, colour: '#eef4ff' },
  { name: 'Mizar', raHours: 13.4, decDeg: 54.93, mag: 2.23, colour: '#edf3ff' },
  { name: 'Alkaid', raHours: 13.79, decDeg: 49.31, mag: 1.86, colour: '#cadcff' },
  { name: 'Talitha', raHours: 8.99, decDeg: 48.04, mag: 3.14, colour: '#f5f5ff' },
  { name: 'Tania Australis', raHours: 10.37, decDeg: 41.5, mag: 3.05, colour: '#ffcb99' },
  { name: 'Psi UMa', raHours: 11.16, decDeg: 44.5, mag: 3.01, colour: '#ffcca0' },
  { name: 'Muscida', raHours: 8.5, decDeg: 60.72, mag: 3.36, colour: '#ffdfa8' },
  // Ursa Minor & Draco
  { name: 'Kochab', raHours: 14.85, decDeg: 74.16, mag: 2.08, colour: '#ffc285' },
  { name: 'Pherkad', raHours: 15.35, decDeg: 71.83, mag: 3.05, colour: '#eef3ff' },
  { name: 'Eltanin', raHours: 17.94, decDeg: 51.49, mag: 2.23, colour: '#ffb878' },
  { name: 'Rastaban', raHours: 17.51, decDeg: 52.3, mag: 2.79, colour: '#ffdca8' },
  { name: 'Thuban', raHours: 14.07, decDeg: 64.38, mag: 3.65, colour: '#eef4ff' },
  { name: 'Athebyne', raHours: 16.4, decDeg: 61.51, mag: 2.74, colour: '#ffd4a0' },
  // Cassiopeia (W shape)
  { name: 'Caph', raHours: 0.15, decDeg: 59.15, mag: 2.27, colour: '#fff5e0' },
  { name: 'Schedar', raHours: 0.68, decDeg: 56.54, mag: 2.23, colour: '#ffc88f' },
  { name: 'Gamma Cas', raHours: 0.95, decDeg: 60.72, mag: 2.47, colour: '#b8d4ff' },
  { name: 'Ruchbah', raHours: 1.43, decDeg: 60.24, mag: 2.68, colour: '#e6efff' },
  { name: 'Segin', raHours: 1.91, decDeg: 63.67, mag: 3.38, colour: '#b8d2ff' },
  // Orion
  { name: 'Betelgeuse', raHours: 5.92, decDeg: 7.41, mag: 0.42, colour: '#ffae70' },
  { name: 'Rigel', raHours: 5.24, decDeg: -8.2, mag: 0.13, colour: '#bed8ff' },
  { name: 'Bellatrix', raHours: 5.42, decDeg: 6.35, mag: 1.64, colour: '#bdd6ff' },
  { name: 'Alnilam', raHours: 5.6, decDeg: -1.2, mag: 1.69, colour: '#b8d4ff' },
  { name: 'Alnitak', raHours: 5.68, decDeg: -1.94, mag: 1.77, colour: '#b4d0ff' },
  { name: 'Mintaka', raHours: 5.53, decDeg: -0.3, mag: 2.23, colour: '#b8d4ff' },
  { name: 'Saiph', raHours: 5.8, decDeg: -9.67, mag: 2.09, colour: '#b8d4ff' },
  // Winter Hexagon & Brightest Stars
  { name: 'Sirius', raHours: 6.75, decDeg: -16.72, mag: -1.46, colour: '#dbeaff' },
  { name: 'Procyon', raHours: 7.66, decDeg: 5.22, mag: 0.34, colour: '#fff2d8' },
  { name: 'Capella', raHours: 5.28, decDeg: 46.0, mag: 0.08, colour: '#ffe6ad' },
  { name: 'Menkalinan', raHours: 5.99, decDeg: 44.95, mag: 1.9, colour: '#eef4ff' },
  { name: 'Mahasim', raHours: 5.99, decDeg: 37.21, mag: 2.62, colour: '#eef4ff' },
  { name: 'Hassaleh', raHours: 4.95, decDeg: 33.17, mag: 2.69, colour: '#ffc288' },
  { name: 'Aldebaran', raHours: 4.6, decDeg: 16.51, mag: 0.86, colour: '#ffbc7a' },
  { name: 'Elnath', raHours: 5.44, decDeg: 28.61, mag: 1.65, colour: '#cadcff' },
  { name: 'Castor', raHours: 7.58, decDeg: 31.89, mag: 1.58, colour: '#edf3ff' },
  { name: 'Pollux', raHours: 7.76, decDeg: 28.03, mag: 1.14, colour: '#ffd19c' },
  { name: 'Alhena', raHours: 6.63, decDeg: 16.4, mag: 1.93, colour: '#eef4ff' },
  { name: 'Tejat', raHours: 6.38, decDeg: 22.51, mag: 2.88, colour: '#ffb982' },
  // Spring Sky: Leo, Boötes, Virgo, Corona Borealis
  { name: 'Arcturus', raHours: 14.26, decDeg: 19.18, mag: -0.05, colour: '#ffc080' },
  { name: 'Izar', raHours: 14.75, decDeg: 27.07, mag: 2.37, colour: '#ffd49e' },
  { name: 'Muphrid', raHours: 13.91, decDeg: 18.4, mag: 2.68, colour: '#ffeaad' },
  { name: 'Seginus', raHours: 14.53, decDeg: 38.31, mag: 3.03, colour: '#f2f5ff' },
  { name: 'Nekkar', raHours: 15.03, decDeg: 40.39, mag: 3.5, colour: '#ffe0a8' },
  { name: 'Spica', raHours: 13.42, decDeg: -11.16, mag: 0.97, colour: '#bdd6ff' },
  { name: 'Vindemiatrix', raHours: 13.04, decDeg: 10.96, mag: 2.83, colour: '#ffe0a8' },
  { name: 'Porrima', raHours: 12.69, decDeg: -1.45, mag: 2.74, colour: '#fff3d6' },
  { name: 'Regulus', raHours: 10.14, decDeg: 11.97, mag: 1.35, colour: '#cadcff' },
  { name: 'Denebola', raHours: 11.82, decDeg: 14.57, mag: 2.14, colour: '#eef4ff' },
  { name: 'Algieba', raHours: 10.33, decDeg: 19.84, mag: 2.28, colour: '#ffd29a' },
  { name: 'Zosma', raHours: 11.24, decDeg: 20.52, mag: 2.56, colour: '#f2f5ff' },
  { name: 'Chertan', raHours: 11.24, decDeg: 15.43, mag: 3.34, colour: '#eef4ff' },
  { name: 'Adhafera', raHours: 10.28, decDeg: 23.42, mag: 3.43, colour: '#fff2d8' },
  { name: 'Alphecca', raHours: 15.58, decDeg: 26.71, mag: 2.23, colour: '#edf3ff' },
  { name: 'Cor Caroli', raHours: 12.93, decDeg: 38.32, mag: 2.89, colour: '#e6efff' },
  { name: 'Alphard', raHours: 9.46, decDeg: -8.66, mag: 1.98, colour: '#ffb878' },
  // Summer Triangle: Vega, Deneb, Altair + Cygnus, Lyra, Aquila
  { name: 'Vega', raHours: 18.62, decDeg: 38.78, mag: 0.03, colour: '#dbeaff' },
  { name: 'Deneb', raHours: 20.69, decDeg: 45.28, mag: 1.25, colour: '#eaf2ff' },
  { name: 'Altair', raHours: 19.85, decDeg: 8.87, mag: 0.77, colour: '#f4f7ff' },
  { name: 'Sadr', raHours: 20.37, decDeg: 40.26, mag: 2.23, colour: '#fff0cc' },
  { name: 'Gienah Cyg', raHours: 20.77, decDeg: 33.97, mag: 2.48, colour: '#ffd4a0' },
  { name: 'Albireo', raHours: 19.51, decDeg: 27.96, mag: 3.08, colour: '#ffd194' },
  { name: 'Fawaris', raHours: 19.75, decDeg: 45.13, mag: 2.87, colour: '#e8f1ff' },
  { name: 'Tarazed', raHours: 19.77, decDeg: 10.61, mag: 2.72, colour: '#ffbf80' },
  { name: 'Alshain', raHours: 19.92, decDeg: 6.41, mag: 3.71, colour: '#ffe7b3' },
  { name: 'Sulafat', raHours: 18.98, decDeg: 32.69, mag: 3.24, colour: '#cadcff' },
  { name: 'Sheliak', raHours: 18.83, decDeg: 33.36, mag: 3.45, colour: '#dce8ff' },
  // Hercules, Ophiuchus, Scorpius
  { name: 'Kornephoros', raHours: 16.5, decDeg: 21.49, mag: 2.77, colour: '#ffde9f' },
  { name: 'Zeta Her', raHours: 16.69, decDeg: 31.6, mag: 2.81, colour: '#fff0cc' },
  { name: 'Rasalgethi', raHours: 17.24, decDeg: 14.39, mag: 3.48, colour: '#ffa86b' },
  { name: 'Rasalhague', raHours: 17.58, decDeg: 12.56, mag: 2.08, colour: '#eef4ff' },
  { name: 'Cebalrai', raHours: 17.72, decDeg: 4.57, mag: 2.77, colour: '#ffd29a' },
  { name: 'Sabik', raHours: 17.17, decDeg: -15.72, mag: 2.43, colour: '#edf3ff' },
  { name: 'Antares', raHours: 16.49, decDeg: -26.43, mag: 0.96, colour: '#ff9961' },
  { name: 'Unukalhai', raHours: 15.74, decDeg: 6.43, mag: 2.65, colour: '#ffc990' },
  // Perseus, Andromeda, Pegasus, Cepheus, Aries
  { name: 'Mirfak', raHours: 3.41, decDeg: 49.86, mag: 1.79, colour: '#fff2d0' },
  { name: 'Algol', raHours: 3.14, decDeg: 40.96, mag: 2.12, colour: '#cadcff' },
  { name: 'Atik', raHours: 3.9, decDeg: 31.88, mag: 2.85, colour: '#c5dcff' },
  { name: 'Alpheratz', raHours: 0.14, decDeg: 29.09, mag: 2.06, colour: '#cadcff' },
  { name: 'Mirach', raHours: 1.16, decDeg: 35.62, mag: 2.05, colour: '#ffae70' },
  { name: 'Almach', raHours: 2.07, decDeg: 42.33, mag: 2.26, colour: '#ffc488' },
  { name: 'Markab', raHours: 23.08, decDeg: 15.21, mag: 2.49, colour: '#d8e9ff' },
  { name: 'Scheat', raHours: 23.06, decDeg: 28.08, mag: 2.42, colour: '#ffab6e' },
  { name: 'Algenib', raHours: 0.22, decDeg: 15.18, mag: 2.83, colour: '#b8d4ff' },
  { name: 'Enif', raHours: 21.74, decDeg: 9.88, mag: 2.39, colour: '#ffbd7a' },
  { name: 'Alderamin', raHours: 21.31, decDeg: 62.59, mag: 2.44, colour: '#f2f5ff' },
  { name: 'Alfirk', raHours: 21.48, decDeg: 70.56, mag: 3.23, colour: '#b8d4ff' },
  { name: 'Errai', raHours: 23.66, decDeg: 77.63, mag: 3.21, colour: '#ffd4a0' },
  { name: 'Hamal', raHours: 2.12, decDeg: 23.46, mag: 2.0, colour: '#ffcb91' },
  { name: 'Sheratan', raHours: 1.91, decDeg: 20.81, mag: 2.64, colour: '#eef4ff' },
  { name: 'Menkar', raHours: 3.04, decDeg: 4.09, mag: 2.53, colour: '#ffae72' },
  { name: 'Diphda', raHours: 0.73, decDeg: -17.99, mag: 2.02, colour: '#ffcf98' },
  { name: 'Fomalhaut', raHours: 22.96, decDeg: -29.62, mag: 1.16, colour: '#e8f1ff' },
  // Extra filler stars across Cancer, Canis Minor, Lepus, Corvus, Libra, Capricornus
  { name: 'Gomeisa', raHours: 7.45, decDeg: 8.29, mag: 2.9, colour: '#cadcff' },
  { name: 'Arneb', raHours: 5.55, decDeg: -17.82, mag: 2.58, colour: '#fff1cc' },
  { name: 'Nihal', raHours: 5.47, decDeg: -20.76, mag: 2.84, colour: '#ffdc9e' },
  { name: 'Mirzam', raHours: 6.38, decDeg: -17.96, mag: 1.98, colour: '#b8d4ff' },
  { name: 'Wezen', raHours: 7.14, decDeg: -26.39, mag: 1.84, colour: '#fff0c8' },
  { name: 'Adhara', raHours: 6.98, decDeg: -28.97, mag: 1.5, colour: '#b8d4ff' },
  { name: 'Gienah Crv', raHours: 12.26, decDeg: -17.54, mag: 2.59, colour: '#d8e9ff' },
  { name: 'Kraz', raHours: 12.57, decDeg: -23.4, mag: 2.65, colour: '#ffe3a8' },
  { name: 'Zubenelgenubi', raHours: 14.85, decDeg: -16.04, mag: 2.75, colour: '#eef4ff' },
  { name: 'Zubeneschamali', raHours: 15.28, decDeg: -9.38, mag: 2.61, colour: '#dbeeff' },
  { name: 'Deneb Algedi', raHours: 21.78, decDeg: -16.13, mag: 2.87, colour: '#eef4ff' },
  { name: 'Sadalmelik', raHours: 22.1, decDeg: -0.32, mag: 2.96, colour: '#ffe2a6' },
  { name: 'Sadalsuud', raHours: 21.53, decDeg: -5.57, mag: 2.91, colour: '#ffe2a6' },
  { name: 'Alnitak-B', raHours: 3.79, decDeg: 24.11, mag: 2.87, colour: '#b8d4ff' },
]

function angularSeparationDeg(alt1: number, az1: number, alt2: number, az2: number): number {
  const a1 = alt1 * DEG
  const a2 = alt2 * DEG
  const dAz = (az2 - az1) * DEG
  const cosSep = Math.sin(a1) * Math.sin(a2) + Math.cos(a1) * Math.cos(a2) * Math.cos(dAz)
  return Math.acos(Math.max(-1, Math.min(1, cosSep))) * RAD
}

/** Pure sky snapshot for any minute of the day and UK season/location preset. */
export function skyAt(rawMinutes: number, location: SkyLocation = SKY_PRESETS.spring): SkySnapshot {
  const minutes = ((rawMinutes % 1440) + 1440) % 1440
  const utcHours = minutes / 60 - location.utcOffsetHours
  const { eqTimeMin, declRad, sunEclLonRad } = solarElements(location.dayOfYear, utcHours)

  const trueSolarMin = minutes + eqTimeMin + 4 * location.longitudeDeg - 60 * location.utcOffsetHours
  const sunHaRad = (trueSolarMin / 4 - 180) * DEG
  const latRad = location.latitudeDeg * DEG
  const sinSunAlt = Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(sunHaRad)
  const sunAltDeg = Math.asin(Math.max(-1, Math.min(1, sinSunAlt))) * RAD
  const sunAzRad = Math.atan2(
    -Math.sin(sunHaRad) * Math.cos(declRad),
    Math.sin(declRad) * Math.cos(latRad) - Math.cos(declRad) * Math.sin(latRad) * Math.cos(sunHaRad),
  )
  const sunAzDeg = wrapDeg(sunAzRad * RAD)
  const { sunriseMinutes, sunsetMinutes } = sunriseSunset(location)

  const sun: SunPosition = {
    altitudeDeg: sunAltDeg,
    azimuthDeg: sunAzDeg,
    direction: altAzToUnit(sunAltDeg, sunAzDeg),
    sunriseMinutes,
    sunsetMinutes,
  }

  // Lunar ecliptic position advancing from the sun by its synodic elongation, tilted 5.14° off the ecliptic.
  const age = (((location.lunarAgeDays + minutes / 1440) % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS
  const phaseRad = (age / SYNODIC_DAYS) * Math.PI * 2
  const moonEclLon = sunEclLonRad + phaseRad
  const moonEclLat = 5.14 * DEG * Math.sin(moonEclLon - 125 * DEG)
  const sinDec = Math.sin(moonEclLat) * Math.cos(OBLIQUITY) + Math.cos(moonEclLat) * Math.sin(OBLIQUITY) * Math.sin(moonEclLon)
  const moonDecDeg = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD
  const moonRaRad = Math.atan2(
    Math.sin(moonEclLon) * Math.cos(OBLIQUITY) - Math.tan(moonEclLat) * Math.sin(OBLIQUITY),
    Math.cos(moonEclLon),
  )
  const moonRaHours = wrapDeg(moonRaRad * RAD) / 15
  const lstDeg = localSiderealDeg(location.dayOfYear, utcHours, location.longitudeDeg)
  const moonHorizontal = equatorialToHorizontal(moonRaHours, moonDecDeg, lstDeg, location.latitudeDeg)
  const illuminatedFraction = (1 - Math.cos(phaseRad)) * 0.5

  // Project Sun direction onto the Moon's local horizontal tangent basis (azimuth Eastward, altitude upward).
  const [sx, sy, sz] = sun.direction
  const mAltRad = moonHorizontal.altitudeDeg * DEG
  const mAzRad = moonHorizontal.azimuthDeg * DEG
  const sDotAz = sx * -Math.cos(mAzRad) + sz * Math.sin(mAzRad)
  const sDotAlt = sx * Math.sin(mAzRad) * Math.sin(mAltRad) + sy * Math.cos(mAltRad) + sz * Math.cos(mAzRad) * Math.sin(mAltRad)
  const brightLimbAngleRad = Math.atan2(sDotAlt, sDotAz)

  const horizonFade = smoothstep(-0.5, 8, moonHorizontal.altitudeDeg)
  const dayContrast = 1 - smoothstep(-6, 18, sunAltDeg) * 0.68
  const visibility = clamp01(horizonFade * dayContrast * (0.25 + 0.75 * illuminatedFraction))

  const moon: MoonPosition = {
    altitudeDeg: moonHorizontal.altitudeDeg,
    azimuthDeg: moonHorizontal.azimuthDeg,
    direction: altAzToUnit(moonHorizontal.altitudeDeg, moonHorizontal.azimuthDeg),
    illuminatedFraction,
    phaseName: phaseNameFor(age),
    brightLimbAngleRad,
    visibility,
  }

  // Limiting visual magnitude transitions continuously from bright daytime sky (none) to astronomical darkness (3.8).
  const limitingMag = sunAltDeg > -1 ? -5 : -1.5 + smoothstep(-1, -14, sunAltDeg) * 5.3
  const stars: VisibleStar[] = []
  if (limitingMag > -2) {
    for (const star of STAR_CATALOG) {
      const pos = equatorialToHorizontal(star.raHours, star.decDeg, lstDeg, location.latitudeDeg)
      if (pos.altitudeDeg <= 1.5 || star.mag > limitingMag) continue
      const magVis = clamp01((limitingMag - star.mag) / 2.2)
      const altFade = smoothstep(1.5, 13, pos.altitudeDeg)
      const moonSep = moon.altitudeDeg > 0 ? angularSeparationDeg(pos.altitudeDeg, pos.azimuthDeg, moon.altitudeDeg, moon.azimuthDeg) : 90
      const moonWash = moon.altitudeDeg > 0 ? 1 - (1 - smoothstep(4, 24, moonSep)) * moon.illuminatedFraction * 0.75 : 1
      const brightness = clamp01(magVis * altFade * moonWash * (0.55 + 0.45 * clamp01((2.5 - star.mag) / 3.8)))
      if (brightness > 0.04) {
        stars.push({
          name: star.name,
          altitudeDeg: pos.altitudeDeg,
          azimuthDeg: pos.azimuthDeg,
          mag: star.mag,
          colour: star.colour,
          brightness,
        })
      }
    }
  }

  return { location, minutes, sun, moon, stars }
}
