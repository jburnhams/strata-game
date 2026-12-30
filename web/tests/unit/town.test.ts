import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  altAzToUnit,
  dayAt,
  findPath,
  finishLightOf,
  loadTurnTheDayTown,
  mixHex,
  placeForJob,
  SKY_PRESETS,
  skyAt,
  sliceToTownDocument,
  STAR_CATALOG,
  sunriseSunset,
  TURN_THE_DAY_TOWN,
} from '../../src/town'
import type { WorldTurnTheDaySlice } from '../../src/api'
import rawTurnTheDaySlice from '../../src/town/turn-the-day-slice.json'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ALL_21_JOBS = [
  'The bakery opens',
  'The milk comes',
  'The owl goes to bed',
  'Breakfast',
  'The post goes out',
  'School starts',
  'The market opens',
  'The library opens',
  'The band practises',
  'The ducks are fed',
  'Lunch',
  'The train goes',
  'The ferry sails',
  'School ends',
  'Football',
  'Tea',
  'The show starts',
  'Bath time',
  'The street lamps come on',
  'Bedtime',
  'The owl gets up',
] as const

describe('astronomy', () => {
  it('maps compass altitude/azimuth into ignifx left-handed world axes', () => {
    const north = altAzToUnit(0, 0)
    const east = altAzToUnit(0, 90)
    const south = altAzToUnit(0, 180)
    const west = altAzToUnit(0, 270)
    const zenith = altAzToUnit(90, 0)

    expect(north[2]).toBeCloseTo(-1, 5)
    expect(east[0]).toBeCloseTo(-1, 5)
    expect(south[2]).toBeCloseTo(1, 5)
    expect(west[0]).toBeCloseTo(1, 5)
    expect(zenith[1]).toBeCloseTo(1, 5)
  })

  it('computes realistic UK sunrise and sunset times across all four seasons', () => {
    const spring = sunriseSunset(SKY_PRESETS.spring)
    const summer = sunriseSunset(SKY_PRESETS.summer)
    const autumn = sunriseSunset(SKY_PRESETS.autumn)
    const winter = sunriseSunset(SKY_PRESETS.winter)

    // UK spring (~15 Apr BST): sunrise ~06:04, sunset ~19:57
    expect(spring.sunriseMinutes).toBeGreaterThan(340)
    expect(spring.sunriseMinutes).toBeLessThan(390)
    expect(spring.sunsetMinutes).toBeGreaterThan(1170)
    expect(spring.sunsetMinutes).toBeLessThan(1225)
    // Summer days are longer than spring/autumn, which are longer than winter.
    expect(summer.sunsetMinutes - summer.sunriseMinutes).toBeGreaterThan(spring.sunsetMinutes - spring.sunriseMinutes)
    expect(spring.sunsetMinutes - spring.sunriseMinutes).toBeGreaterThan(autumn.sunsetMinutes - autumn.sunriseMinutes)
    expect(autumn.sunsetMinutes - autumn.sunriseMinutes).toBeGreaterThan(winter.sunsetMinutes - winter.sunriseMinutes)
  })

  it('tracks real Moon phase names, daytime vs night visibility, and star visibility', () => {
    expect(STAR_CATALOG.length).toBeGreaterThan(90)
    // Exercise every lunar phase bucket.
    const phases = [0, 3.5, 7.5, 11, 14.8, 18.5, 22.5, 26].map(
      lunarAgeDays => skyAt(0, { ...SKY_PRESETS.spring, lunarAgeDays }).moon.phaseName,
    )
    expect(phases).toEqual([
      'New moon',
      'Waxing crescent',
      'First quarter',
      'Waxing gibbous',
      'Full moon',
      'Waning gibbous',
      'Last quarter',
      'Waning crescent',
    ])

    // Midday: sun high, zero stars visible.
    const noon = skyAt(780, SKY_PRESETS.spring)
    expect(noon.sun.altitudeDeg).toBeGreaterThan(40)
    expect(noon.stars).toHaveLength(0)

    // Pre-dawn UK winter (04:00 GMT): dark sky, Moon below horizon, rich visible starfield.
    const deepNight = skyAt(240, SKY_PRESETS.winter)
    expect(deepNight.sun.altitudeDeg).toBeLessThan(-14)
    expect(deepNight.stars.length).toBeGreaterThan(25)
    expect(deepNight.moon.visibility).toBe(0)

    // Evening UK spring (21:30 BST): waxing gibbous Moon visible above horizon washing very faint stars near it.
    const evening = skyAt(1290, SKY_PRESETS.spring)
    expect(evening.moon.altitudeDeg).toBeGreaterThan(0)
    expect(evening.moon.visibility).toBeGreaterThan(0.3)

    // Spherical tangent-plane projection points bright limb toward the Sun (~+48.6°, not flat -23.8°).
    const limbDeg = (skyAt(1260, SKY_PRESETS.spring).moon.brightLimbAngleRad * 180) / Math.PI
    expect(limbDeg).toBeGreaterThan(40)
    expect(limbDeg).toBeLessThan(60)

    // Twilight (sun just below horizon): fewer stars than full night.
    const springSun = sunriseSunset(SKY_PRESETS.spring)
    const twilight = skyAt(springSun.sunsetMinutes + 25, SKY_PRESETS.spring)
    expect(twilight.stars.length).toBeLessThan(deepNight.stars.length)
  })
})

describe('dayAt', () => {
  it('is a pure function of minutes since midnight and wraps negatives', () => {
    expect(dayAt(480)).toEqual(dayAt(480))
    expect(dayAt(-60)).toEqual(dayAt(1380))
    expect(dayAt(480 + 1440)).toEqual(dayAt(480))
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('produces zero direct light (no shadows) on moonless dark nights and real sources otherwise', () => {
    // UK winter at 04:00 GMT (moonless astronomical night): ZERO directional light!
    const moonless = dayAt(240, SKY_PRESETS.winter)
    expect(moonless.phase).toBe('night')
    expect(moonless.isNight).toBe(true)
    expect(moonless.directSource).toBe('none')
    expect(moonless.sunIntensity).toBe(0)
    expect(moonless.lampGlow).toBe(1)
    expect(moonless.windowGlow).toBe(1)
    expect(moonless.groundColour).toBe('#080c18')

    // UK spring evening (~22:00 BST): Moon above horizon -> soft moonlight direct source.
    const moonlit = dayAt(1320, SKY_PRESETS.spring)
    expect(moonlit.directSource).toBe('moon')
    expect(moonlit.sunIntensity).toBeGreaterThan(0)
    expect(moonlit.sunIntensity).toBeLessThan(0.35)
    expect(moonlit.lampGlow).toBe(1)

    const springSun = sunriseSunset(SKY_PRESETS.spring)

    // Dawn / sunrise transition in UK spring.
    const dawn = dayAt(springSun.sunriseMinutes + 10, SKY_PRESETS.spring)
    expect(dawn.phase).toBe('dawn')
    expect(dawn.directSource).toBe('sun')
    expect(dawn.sunIntensity).toBeGreaterThan(0)

    // Midday UK spring: bright sun, lamps off, windows dark.
    const midday = dayAt(780, SKY_PRESETS.spring)
    expect(midday.phase).toBe('midday')
    expect(midday.directSource).toBe('sun')
    expect(midday.lampGlow).toBe(0)
    expect(midday.windowGlow).toBe(0)

    // Morning, afternoon, and dusk phases.
    expect(dayAt(540, SKY_PRESETS.spring).phase).toBe('morning')
    expect(dayAt(960, SKY_PRESETS.spring).phase).toBe('afternoon')
    expect(dayAt(springSun.sunsetMinutes - 10, SKY_PRESETS.spring).phase).toBe('dusk')
    // Evening twilight just after sunset with moon below horizon hits 'none' branch in twilight.
    const twilightNoMoon = dayAt(springSun.sunsetMinutes + 15, { ...SKY_PRESETS.spring, lunarAgeDays: 0 })
    expect(twilightNoMoon.directSource).toBe('none')
    expect(twilightNoMoon.sunIntensity).toBe(0)
    // Morning twilight before sunrise (sunAlt in [-4, 0]).
    const preRise = dayAt(springSun.sunriseMinutes - 10, SKY_PRESETS.spring)
    expect(preRise.skyIntensity).toBeGreaterThan(0.16)
    expect(preRise.groundColour).not.toBe('#080c18')
    // Moon above horizon during daytime does not trigger moonlight directSource.
    const dayMoon = dayAt(1020, SKY_PRESETS.spring)
    expect(dayMoon.directSource).toBe('sun')
    // Low moon near horizon hits moon-rise warm colour interpolation and positive sunAlt twilight fill branch.
    const lowMoon = dayAt(900, { ...SKY_PRESETS.spring, lunarAgeDays: 14.8 })
    expect(lowMoon.skyColour).toBeTruthy()
    expect(dayAt(springSun.sunriseMinutes + 2, SKY_PRESETS.spring).sunColour).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('derives finish light direction, warmth, and night factor from dayAt', () => {
    const springSun = sunriseSunset(SKY_PRESETS.spring)
    const noon = finishLightOf(dayAt(780, SKY_PRESETS.spring))
    expect(noon.towards).not.toBeNull()
    expect(noon.night).toBe(0)
    expect(noon.warmth).toBeLessThan(0.1)

    const sunset = finishLightOf(dayAt(springSun.sunsetMinutes - 5, SKY_PRESETS.spring))
    expect(sunset.towards).not.toBeNull()
    expect(sunset.warmth).toBeGreaterThan(0.6)

    const moonlit = finishLightOf(dayAt(1320, SKY_PRESETS.spring))
    expect(moonlit.towards).not.toBeNull()
    expect(moonlit.night).toBe(1)

    const moonless = finishLightOf(dayAt(240, SKY_PRESETS.winter))
    expect(moonless.towards).toBeNull()
    expect(moonless.night).toBe(1)

    // While the sun disc is visible near the horizon (-1.8° < alt < 0°), use the sky's exact sun direction (negative Y).
    let lowMin = springSun.sunsetMinutes
    while (dayAt(lowMin, SKY_PRESETS.spring).sky.sun.altitudeDeg > -0.5) lowMin += 1
    const lowDay = dayAt(lowMin, SKY_PRESETS.spring)
    expect(lowDay.sky.sun.altitudeDeg).toBeGreaterThan(-1.8)
    expect(lowDay.sky.sun.altitudeDeg).toBeLessThan(0)
    expect(finishLightOf(lowDay).towards).toEqual(lowDay.sky.sun.direction)
    expect(finishLightOf(lowDay).towards![1]).toBeLessThan(0)
  })
})

describe('TURN_THE_DAY_TOWN and findPath', () => {
  it('converts canonical RH Y-up Market World slice coordinates cleanly without negative zero', () => {
    const converted = sliceToTownDocument(rawTurnTheDaySlice as unknown as WorldTurnTheDaySlice)
    const tower = converted.buildings.find(b => b.id === 'clock_tower')!
    const library = converted.buildings.find(b => b.id === 'library')!
    const theatre = converted.buildings.find(b => b.id === 'theatre')!
    expect(Object.is(tower.x, 0)).toBe(true)
    expect(Object.is(tower.y, 0)).toBe(true)
    expect(Object.is(tower.yaw_deg, 0)).toBe(true)
    expect([library.x, library.yaw_deg]).toEqual([-10, 90])
    expect([theatre.x, theatre.yaw_deg]).toEqual([10, -90])
    expect(converted.lamps).toHaveLength(4)
    expect(converted.fixtures).toHaveLength(9)
    expect(converted.places.bakery!.stand_spot).toEqual([-10, 0, -9.8])
  })

  it('aborts a stalled slice request after its deadline so callers can fall back', async () => {
    vi.useFakeTimers()
    let sawAbort = false
    vi.stubGlobal(
      'fetch',
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener('abort', () => {
            sawAbort = true
            reject(new DOMException('Slice request aborted', 'AbortError'))
          })
        }),
    )
    const pending = loadTurnTheDayTown(15)
    const caught = expect(pending).rejects.toThrow('Slice request aborted')
    vi.advanceTimersByTime(14)
    expect(sawAbort).toBe(false)
    vi.advanceTimersByTime(1)
    expect(sawAbort).toBe(true)
    await caught
  })

  it('keeps all footpath nodes and links clear of rotated fallback building footprints', () => {
    const insideBuilding = (x: number, z: number) =>
      TURN_THE_DAY_TOWN.buildings.find(b => {
        const halfW = b.yaw_deg % 180 === 0 ? b.size_m[0] / 2 : b.size_m[2] / 2
        const halfD = b.yaw_deg % 180 === 0 ? b.size_m[2] / 2 : b.size_m[0] / 2
        return Math.abs(x - b.x) < halfW && Math.abs(z - b.z) < halfD
      })
    const byId = new Map(TURN_THE_DAY_TOWN.network.nodes.map(n => [n.id, n]))
    for (const node of TURN_THE_DAY_TOWN.network.nodes) {
      expect(insideBuilding(node.x, node.z), `node ${node.id}`).toBeUndefined()
    }
    for (const link of TURN_THE_DAY_TOWN.network.links) {
      const a = byId.get(link.start)!
      const b = byId.get(link.end)!
      for (let i = 0; i <= 20; i += 1) {
        const t = i / 20
        expect(insideBuilding(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), `link ${link.id} t=${t}`).toBeUndefined()
      }
    }
  })

  it('looks at each building from in front of its door', () => {
    for (const { target_id, camera_spot } of Object.values(TURN_THE_DAY_TOWN.places)) {
      const b = TURN_THE_DAY_TOWN.buildings.find(({ id }) => id === target_id)
      if (!b || b.id === 'boathouse') continue // that one is seen from the town, with the ferry
      const yaw = (b.yaw_deg * Math.PI) / 180
      const before = (camera_spot[0] - b.x) * Math.sin(yaw) + (camera_spot[2] - b.z) * Math.cos(yaw)
      expect(before, b.id).toBeGreaterThan(b.size_m[2] / 2 + 4)
    }
  })

  it('maps all 21 Turn the Day jobs to A*-reachable places', () => {
    for (const job of ALL_21_JOBS) {
      const place = placeForJob(TURN_THE_DAY_TOWN, job)
      expect(place.bell_note).toMatch(/^[A-G][45]$/)
      const path = findPath(TURN_THE_DAY_TOWN.network, 'sq_center', place.approach_node_id)
      expect(path.length).toBeGreaterThanOrEqual(1)
    }
    expect(() => placeForJob(TURN_THE_DAY_TOWN, 'Unknown chore')).toThrow('no place for job')
  })

  it('handles same-node, missing-node, disallowed-link, dangling-link, and unreachable paths', () => {
    const net = {
      nodes: [
        { id: 'a', x: 0, y: 0, z: 0, kind: 'junction' as const },
        { id: 'b', x: 3, y: 0, z: 0, kind: 'stop' as const },
        { id: 'c', x: 10, y: 0, z: 0, kind: 'stop' as const },
      ],
      links: [
        { id: 'e1', start: 'a', end: 'b', kind: 'water' as const, width_m: 4, bidirectional: false },
        { id: 'e2', start: 'a', end: 'missing', kind: 'footpath' as const, width_m: 2, bidirectional: true },
        { id: 'e3', start: 'missing2', end: 'b', kind: 'footpath' as const, width_m: 2, bidirectional: true },
      ],
    }
    expect(findPath(net, 'a', 'a')).toEqual(['a'])
    expect(findPath(net, 'nope', 'a')).toEqual([])
    expect(findPath(net, 'a', 'nope')).toEqual([])
    expect(findPath(net, 'a', 'c')).toEqual([])
    expect(findPath(net, 'a', 'b', ['footpath'])).toEqual([])
    expect(findPath(net, 'a', 'b', ['water'])).toEqual(['a', 'b'])
    expect(findPath(net, 'b', 'a', ['water'])).toEqual([])

    const multi = {
      nodes: [
        { id: 's', x: 0, y: 0, z: 0, kind: 'junction' as const },
        { id: 'm1', x: 5, y: 0, z: 5, kind: 'junction' as const },
        { id: 'm2', x: 2, y: 0, z: 0, kind: 'junction' as const },
        { id: 'g', x: 4, y: 0, z: 0, kind: 'stop' as const },
      ],
      links: [
        { id: 'r1', start: 's', end: 'm1', kind: 'road' as const, width_m: 4, bidirectional: true },
        { id: 'r2', start: 'm1', end: 'g', kind: 'road' as const, width_m: 4, bidirectional: true },
        { id: 'r3', start: 's', end: 'm2', kind: 'road' as const, width_m: 4, bidirectional: true },
        { id: 'r4', start: 'm2', end: 'g', kind: 'road' as const, width_m: 4, bidirectional: true },
        { id: 'r5', start: 'm1', end: 'm2', kind: 'road' as const, width_m: 4, bidirectional: true },
      ],
    }
    expect(findPath(multi, 's', 'g')).toEqual(['s', 'm2', 'g'])
  })
})
