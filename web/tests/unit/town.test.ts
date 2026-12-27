import { describe, expect, it } from 'vite-plus/test'
import { dayAt, findPath, placeForJob, TURN_THE_DAY_TOWN } from '../../src/town'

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

describe('dayAt', () => {
  it('is a pure function of minutes since midnight and wraps negatives', () => {
    expect(dayAt(480)).toEqual(dayAt(480))
    expect(dayAt(-60)).toEqual(dayAt(1380))
    expect(dayAt(480 + 1440)).toEqual(dayAt(480))
  })

  it('covers night, dawn, morning, midday, afternoon, and dusk lighting', () => {
    expect(dayAt(120).phase).toBe('night')
    expect(dayAt(120).isNight).toBe(true)
    expect(dayAt(120).lampGlow).toBe(1)
    expect(dayAt(120).windowGlow).toBe(0.9)

    expect(dayAt(340).phase).toBe('dawn')
    expect(dayAt(340).lampGlow).toBe(1)
    expect(dayAt(340).windowGlow).toBe(0.7)

    expect(dayAt(390).phase).toBe('dawn')
    expect(dayAt(540).phase).toBe('morning')
    expect(dayAt(720).phase).toBe('midday')
    expect(dayAt(720).lampGlow).toBe(0)
    expect(dayAt(720).windowGlow).toBe(0)

    expect(dayAt(960).phase).toBe('afternoon')
    expect(dayAt(1140).phase).toBe('dusk')
    expect(dayAt(1140).lampGlow).toBeGreaterThan(0)

    expect(dayAt(1260).phase).toBe('night')
    expect(dayAt(1260).isNight).toBe(true)
    expect(dayAt(1260).windowGlow).toBe(0.9)

    // Smooth twilight blends at sunrise (360) and sunset (1200): no intensity or position snaps.
    expect(Math.abs(dayAt(360).sunIntensity - dayAt(360.001).sunIntensity)).toBeLessThan(0.05)
    expect(Math.abs(dayAt(1200).sunIntensity - dayAt(1200.001).sunIntensity)).toBeLessThan(0.05)
    expect(Math.abs(dayAt(1200).sunAt[0] - dayAt(1200.001).sunAt[0])).toBeLessThan(0.05)
    expect(dayAt(345).lampGlow).toBe(1)
    expect(dayAt(375).phase).toBe('dawn')
    expect(dayAt(1185).phase).toBe('dusk')
    expect(dayAt(1215).lampGlow).toBe(1)
  })
})

describe('TURN_THE_DAY_TOWN and findPath', () => {
  it('keeps all footpath nodes and edges clear of rotated fallback building footprints', () => {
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
    for (const edge of TURN_THE_DAY_TOWN.network.edges) {
      const a = byId.get(edge.start)!
      const b = byId.get(edge.end)!
      for (let i = 0; i <= 20; i += 1) {
        const t = i / 20
        expect(insideBuilding(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), `edge ${edge.id} t=${t}`).toBeUndefined()
      }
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

  it('handles same-node, missing-node, disallowed-edge, dangling-edge, and unreachable paths', () => {
    const net = {
      nodes: [
        { id: 'a', x: 0, y: 0, z: 0, kind: 'junction' as const },
        { id: 'b', x: 3, y: 0, z: 0, kind: 'stop' as const },
        { id: 'c', x: 10, y: 0, z: 0, kind: 'stop' as const },
      ],
      edges: [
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
      edges: [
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
