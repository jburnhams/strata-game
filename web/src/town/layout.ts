// Shared 6-layer TownDocument types (mirroring `strata_python.model3d.town`), A* pathfinding, and the Turn the Day town.

export type GridSurface = 'grass' | 'cobble' | 'road' | 'water' | 'bridge' | 'park' | 'plaza' | 'sand' | 'cliff' | 'pitch'
export type ZoneKind = 'none' | 'residential' | 'commercial' | 'civic' | 'industrial' | 'park'
export type NetworkNodeKind = 'junction' | 'crossing' | 'stop' | 'door' | 'landing' | 'portal'
export type NetworkEdgeKind = 'road' | 'footpath' | 'rail' | 'water' | 'bridge'
export type Vec3 = readonly [number, number, number]

export type TerrainPatch = {
  readonly name: string
  readonly surface: GridSurface
  readonly x: number
  readonly z: number
  readonly width_m: number
  readonly depth_m: number
  readonly y: number
  readonly zone: ZoneKind
}

export type NetworkNode = {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly kind: NetworkNodeKind
}

export type NetworkEdge = {
  readonly id: string
  readonly start: string
  readonly end: string
  readonly kind: NetworkEdgeKind
  readonly width_m: number
  readonly bidirectional: boolean
}

export type TownNetwork = {
  readonly nodes: readonly NetworkNode[]
  readonly edges: readonly NetworkEdge[]
}

export type AssetRef = {
  readonly etch_name: string
  readonly variant: string
}

export type PlacedBuilding = {
  readonly id: string
  readonly label: string
  readonly building_type: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw_deg: number
  readonly size_m: Vec3
  readonly wallColour: string
  readonly roofColour: string
  readonly asset: AssetRef
  readonly door_world: Vec3
  readonly stand_spot: Vec3
  readonly camera_spot: Vec3
  readonly unlock_level: number
}

export type TownPlace = {
  readonly id: string
  readonly label: string
  readonly target_id: string
  readonly approach_node_id: string
  readonly stand_spot: Vec3
  readonly camera_spot: Vec3
  readonly camera_look_at: Vec3
  readonly bell_note: string
  readonly jobs: readonly string[]
}

/** Something that shows what a place is for where it has no building, or not only one. */
export type TownProp = {
  readonly etch_name: string
  readonly at: Vec3
  readonly turn: number
  readonly scale: number
  /** The plain shape that stands for it when there is no model. */
  readonly plain: { readonly shape: 'box' | 'ball' | 'cone' | 'post'; readonly colour: string; readonly size: Vec3 }
}

export type TownDocument = {
  readonly id: string
  readonly name: string
  readonly patches: readonly TerrainPatch[]
  readonly network: TownNetwork
  readonly buildings: readonly PlacedBuilding[]
  readonly places: Readonly<Record<string, TownPlace>>
  readonly lamps: readonly Vec3[]
  readonly props: readonly TownProp[]
}

type PathNode = Pick<NetworkNode, 'id' | 'x' | 'y' | 'z'>
type PathEdge = Pick<NetworkEdge, 'start' | 'end' | 'kind' | 'bidirectional'>
type PathNetwork = {
  readonly nodes: readonly PathNode[]
  readonly edges: readonly PathEdge[]
}

/** Shortest sequence of node IDs from `startId` to `goalId` via A*, or `[]` if unreachable. */
export function findPath(
  network: PathNetwork,
  startId: string,
  goalId: string,
  allowedKinds: readonly NetworkEdgeKind[] = ['footpath', 'road', 'bridge'],
): string[] {
  const byId = new Map(network.nodes.map(node => [node.id, node]))
  if (!byId.has(startId) || !byId.has(goalId)) return []
  if (startId === goalId) return [startId]

  const allowed = new Set(allowedKinds)
  const adj = new Map<string, { id: string; cost: number }[]>()
  for (const node of network.nodes) adj.set(node.id, [])
  const dist = (a: PathNode, b: PathNode) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

  for (const edge of network.edges) {
    if (!allowed.has(edge.kind)) continue
    const a = byId.get(edge.start)
    const b = byId.get(edge.end)
    if (!a || !b) continue
    const cost = dist(a, b)
    adj.get(edge.start)!.push({ id: edge.end, cost })
    if (edge.bidirectional) adj.get(edge.end)!.push({ id: edge.start, cost })
  }

  const goal = byId.get(goalId)!
  const h = (id: string) => dist(byId.get(id)!, goal)
  const open = new Set<string>([startId])
  const cameFrom = new Map<string, string>()
  const gScore = new Map<string, number>([[startId, 0]])
  const fScore = new Map<string, number>([[startId, h(startId)]])

  while (open.size > 0) {
    let current = ''
    let bestF = Infinity
    for (const id of open) {
      const f = fScore.get(id)!
      if (f < bestF) {
        bestF = f
        current = id
      }
    }
    if (current === goalId) {
      const path = [current]
      while (cameFrom.has(current)) {
        current = cameFrom.get(current)!
        path.push(current)
      }
      return path.reverse()
    }
    open.delete(current)
    const curG = gScore.get(current)!
    for (const next of adj.get(current)!) {
      const tentative = curG + next.cost
      if (tentative < (gScore.get(next.id) ?? Infinity)) {
        cameFrom.set(next.id, current)
        gScore.set(next.id, tentative)
        fScore.set(next.id, tentative + h(next.id))
        open.add(next.id)
      }
    }
  }
  return []
}

/** Return the `TownPlace` matching a `days.py` job string (all 21 jobs map to a named place). */
export function placeForJob(town: TownDocument, job: string): TownPlace {
  const found = Object.values(town.places).find(place => place.jobs.includes(job))
  if (!found) throw new Error(`Town ${town.id} has no place for job "${job}".`)
  return found
}

const bldg = (
  id: string,
  label: string,
  building_type: string,
  x: number,
  z: number,
  size_m: Vec3,
  wallColour: string,
  roofColour: string,
  etch_name: string,
  variant: string,
  unlock_level: number,
  yaw_deg = 0,
): PlacedBuilding => ({
  id,
  label,
  building_type,
  x,
  y: 0,
  z,
  yaw_deg,
  size_m,
  wallColour,
  roofColour,
  asset: { etch_name, variant },
  door_world: [x, 0, z + size_m[2] * 0.5],
  stand_spot: [x, 0, z + size_m[2] * 0.5 + 1.4],
  camera_spot: [x + 4, 8, z + size_m[2] * 0.5 + 12],
  unlock_level,
})

const prop = (
  etch_name: string,
  at: Vec3,
  turn: number,
  scale: number,
  shape: TownProp['plain']['shape'],
  colour: string,
  size: Vec3,
): TownProp => ({ etch_name, at, turn, scale, plain: { shape, colour, size } })

export const TURN_THE_DAY_TOWN: TownDocument = {
  id: 'turn_the_day',
  name: 'Clock Tower Square',
  patches: [
    { name: 'ground', surface: 'grass', x: 0, z: 0, width_m: 64, depth_m: 44, y: -0.05, zone: 'none' },
    { name: 'square', surface: 'cobble', x: 0, z: 2, width_m: 18, depth_m: 14, y: 0.02, zone: 'civic' },
    { name: 'high_street', surface: 'road', x: 0, z: -7, width_m: 48, depth_m: 4, y: 0.03, zone: 'none' },
    { name: 'park', surface: 'park', x: -20, z: 2, width_m: 14, depth_m: 14, y: 0.01, zone: 'park' },
    { name: 'pitch', surface: 'pitch', x: -20, z: 5.5, width_m: 9, depth_m: 5.5, y: 0.02, zone: 'park' },
    { name: 'track', surface: 'road', x: 22, z: 9.4, width_m: 13, depth_m: 1.8, y: 0.02, zone: 'none' },
    { name: 'river', surface: 'water', x: 0, z: 16, width_m: 64, depth_m: 6, y: -0.04, zone: 'none' },
    { name: 'bridge', surface: 'bridge', x: 0, z: 16, width_m: 4.5, depth_m: 6.8, y: 0.14, zone: 'none' },
  ],
  network: {
    nodes: [
      { id: 'sq_center', x: 0, y: 0, z: 4.5, kind: 'junction' },
      { id: 'sq_east', x: 3.5, y: 0, z: 0, kind: 'junction' },
      { id: 'cross', x: 0, y: 0, z: -7, kind: 'crossing' },
      { id: 'hs_w', x: -12, y: 0, z: -7, kind: 'junction' },
      { id: 'hs_e', x: 12, y: 0, z: -7, kind: 'junction' },
      { id: 'hs_far_e', x: 18.5, y: 0, z: -7, kind: 'junction' },
      { id: 'park_entry', x: -13, y: 0, z: 2, kind: 'junction' },
      { id: 'park_pond', x: -22, y: 0, z: -1, kind: 'stop' },
      { id: 'park_pitch', x: -20, y: 0, z: 5.5, kind: 'stop' },
      { id: 'owl_perch', x: -24, y: 0, z: 9, kind: 'stop' },
      { id: 'door_bakery', x: -10, y: 0, z: -10, kind: 'door' },
      { id: 'door_school', x: 0, y: 0, z: -10, kind: 'door' },
      { id: 'door_post', x: 10, y: 0, z: -10, kind: 'door' },
      { id: 'door_potion', x: 18.5, y: 0, z: -10.0, kind: 'door' },
      { id: 'door_library', x: -6.8, y: 0, z: 2, kind: 'door' },
      { id: 'lib_south_e', x: -6.8, y: 0, z: 6.0, kind: 'junction' },
      { id: 'lib_south_w', x: -13, y: 0, z: 6.0, kind: 'junction' },
      { id: 'door_theatre', x: 6.7, y: 0, z: 2, kind: 'door' },
      { id: 'the_south_w', x: 6.7, y: 0, z: 6.5, kind: 'junction' },
      { id: 'the_south_e', x: 13.5, y: 0, z: 6.5, kind: 'junction' },
      { id: 'door_station', x: 16, y: 0, z: 7, kind: 'door' },
      { id: 'landing', x: -5, y: 0, z: 12.6, kind: 'landing' },
    ],
    edges: [
      { id: 'e_sq_east', start: 'sq_center', end: 'sq_east', kind: 'footpath', width_m: 2.5, bidirectional: true },
      { id: 'e_east_cross', start: 'sq_east', end: 'cross', kind: 'footpath', width_m: 2.5, bidirectional: true },
      { id: 'e_hs_w', start: 'hs_w', end: 'cross', kind: 'road', width_m: 4, bidirectional: true },
      { id: 'e_hs_e', start: 'cross', end: 'hs_e', kind: 'road', width_m: 4, bidirectional: true },
      { id: 'e_hs_far_e', start: 'hs_e', end: 'hs_far_e', kind: 'road', width_m: 4, bidirectional: true },
      { id: 'e_potion', start: 'hs_far_e', end: 'door_potion', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_bakery', start: 'hs_w', end: 'door_bakery', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_school', start: 'cross', end: 'door_school', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_post', start: 'hs_e', end: 'door_post', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_sq_lib', start: 'sq_center', end: 'door_library', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_sq_the', start: 'sq_center', end: 'door_theatre', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_lib_se', start: 'door_library', end: 'lib_south_e', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_lib_sw', start: 'lib_south_e', end: 'lib_south_w', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_lib_park', start: 'lib_south_w', end: 'park_entry', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_park_pond', start: 'park_entry', end: 'park_pond', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_park_pitch', start: 'park_entry', end: 'park_pitch', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_pitch_owl', start: 'park_pitch', end: 'owl_perch', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_the_sw', start: 'door_theatre', end: 'the_south_w', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_the_se', start: 'the_south_w', end: 'the_south_e', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_the_sta', start: 'the_south_e', end: 'door_station', kind: 'footpath', width_m: 2, bidirectional: true },
      { id: 'e_sq_land', start: 'sq_center', end: 'landing', kind: 'footpath', width_m: 2, bidirectional: true },
    ],
  },
  buildings: [
    bldg('clock_tower', 'Clock Tower', 'clock_tower', 0, 0, [3.6, 11.2, 3.6], '#dfd5c2', '#4c5460', 'clock tower', '', 1),
    bldg('bakery', 'Bakery', 'bakery', -10, -13, [5.4, 4.8, 4.2], '#d49a6a', '#8c4b39', 'bakery', '', 1),
    bldg('school', 'School', 'school', 0, -13.5, [6.8, 5.2, 4.6], '#b86c52', '#4b5563', 'school', 'town', 1),
    bldg('post_office', 'Post Office', 'post_office', 10, -13, [5.2, 4.6, 4.2], '#c89b60', '#515b66', 'post office', 'town', 2),
    bldg('potion_shop', "Bramble's Potion Shop", 'potion_shop', 18.5, -13, [5.6, 4.8, 4.5], '#6f5a7e', '#3e3552', 'potion shop', '', 1),
    bldg('library', 'Library', 'library', -10, 2, [5.2, 4.9, 4.4], '#dfd8c8', '#525c68', 'library', 'town', 3, 90),
    bldg('theatre', 'Theatre', 'theatre', 10, 2, [5.8, 5.6, 4.6], '#e8dcc4', '#9e4c36', 'theatre', '', 4, -90),
    bldg('station', 'Station', 'station', 16, 4, [6.0, 4.6, 4.0], '#a85a40', '#4d535c', 'station', 'town', 5),
    bldg('market_stall', 'Market Stall', 'market_stall', 5.2, -2.5, [3.2, 2.7, 2.2], '#caa06a', '#b83f35', 'market stall', '', 6),
    bldg('bandstand', 'Bandstand', 'bandstand', -17, -2.5, [3.8, 3.6, 3.8], '#d8d0c0', '#8f4f3c', 'bandstand', '', 7),
    bldg('cottage', 'Cottages', 'cottage', -18, -13, [4.6, 4.0, 3.8], '#e2d7c2', '#8f6b42', 'cottage', 'town', 8),
    bldg('boathouse', 'Boathouse', 'boathouse', -10, 12.2, [4.4, 3.8, 3.4], '#9b6443', '#6b727a', 'boathouse', '', 9),
  ],
  places: {
    bakery: {
      id: 'bakery',
      label: 'Bakery',
      target_id: 'bakery',
      approach_node_id: 'door_bakery',
      stand_spot: [-10, 0, -9.8],
      camera_spot: [-6.2, 3.8, -0.8],
      camera_look_at: [-10, 1.5, -8.5],
      bell_note: 'C4',
      jobs: ['The bakery opens'],
    },
    milk_stand: {
      id: 'milk_stand',
      label: 'Cottages',
      target_id: 'cottage',
      approach_node_id: 'hs_w',
      stand_spot: [-18, 0, -10],
      camera_spot: [-14, 5, 3.5],
      camera_look_at: [-16.8, 2.1, -11],
      bell_note: 'D4',
      jobs: ['The milk comes', 'Breakfast', 'Tea', 'Bath time', 'Bedtime'],
    },
    school: {
      id: 'school',
      label: 'School',
      target_id: 'school',
      approach_node_id: 'door_school',
      stand_spot: [0, 0, -9.8],
      camera_spot: [1.5, 4.5, 2],
      camera_look_at: [0, 2.6, -12],
      bell_note: 'E4',
      jobs: ['School starts', 'Lunch', 'School ends'],
    },
    post_office: {
      id: 'post_office',
      label: 'Post Office',
      target_id: 'post_office',
      approach_node_id: 'door_post',
      stand_spot: [10, 0, -9.8],
      camera_spot: [6.5, 4.5, 1.2],
      camera_look_at: [10, 2.4, -11.5],
      bell_note: 'F4',
      jobs: ['The post goes out'],
    },
    potion_shop: {
      id: 'potion_shop',
      label: 'Potion Shop',
      target_id: 'potion_shop',
      approach_node_id: 'door_potion',
      stand_spot: [18.5, 0, -9.8],
      camera_spot: [15.5, 3.6, -1.8],
      camera_look_at: [18.5, 1.5, -10.5],
      bell_note: 'C5',
      jobs: [],
    },
    market_stall: {
      id: 'market_stall',
      label: 'Market',
      target_id: 'market_stall',
      approach_node_id: 'sq_center',
      stand_spot: [5.2, 0, 0.2],
      camera_spot: [6, 3.2, 5.5],
      camera_look_at: [5.2, 1.2, -2],
      bell_note: 'G4',
      jobs: ['The market opens'],
    },
    library: {
      id: 'library',
      label: 'Library',
      target_id: 'library',
      approach_node_id: 'door_library',
      stand_spot: [-6.5, 0, 2],
      camera_spot: [2.6, 4.5, 2.7],
      camera_look_at: [-8.5, 2.4, 2],
      bell_note: 'A4',
      jobs: ['The library opens'],
    },
    bandstand: {
      id: 'bandstand',
      label: 'Bandstand',
      target_id: 'bandstand',
      approach_node_id: 'park_entry',
      stand_spot: [-17, 0, 0.5],
      camera_spot: [-19.5, 4, 8],
      camera_look_at: [-16.5, 1.7, -2.5],
      bell_note: 'B4',
      jobs: ['The band practises'],
    },
    duck_pond: {
      id: 'duck_pond',
      label: 'Duck Pond',
      target_id: 'park_pond',
      approach_node_id: 'park_pond',
      stand_spot: [-22, 0, -1],
      camera_spot: [-18, 4.2, 2.8],
      camera_look_at: [-24.8, 0.8, -1],
      bell_note: 'C5',
      jobs: ['The ducks are fed'],
    },
    football_pitch: {
      id: 'football_pitch',
      label: 'Pitch',
      target_id: 'park_pitch',
      approach_node_id: 'park_pitch',
      stand_spot: [-20, 0, 5.5],
      camera_spot: [-20, 6, -6],
      camera_look_at: [-20, 0.8, 5.5],
      bell_note: 'D5',
      jobs: ['Football'],
    },
    station: {
      id: 'station',
      label: 'Station',
      target_id: 'station',
      approach_node_id: 'door_station',
      stand_spot: [16, 0, 7.2],
      camera_spot: [14, 5, 18.5],
      camera_look_at: [17.5, 1.8, 5.5],
      bell_note: 'E5',
      jobs: ['The train goes'],
    },
    landing: {
      id: 'landing',
      label: 'Landing',
      target_id: 'boathouse',
      approach_node_id: 'landing',
      stand_spot: [-5, 0, 12.6],
      camera_spot: [-1, 4.5, 4],
      camera_look_at: [-6.6, 1.3, 14.5],
      bell_note: 'F5',
      jobs: ['The ferry sails'],
    },
    theatre: {
      id: 'theatre',
      label: 'Theatre',
      target_id: 'theatre',
      approach_node_id: 'door_theatre',
      stand_spot: [6.5, 0, 2],
      camera_spot: [-2.7, 4.5, 2.7],
      camera_look_at: [8.5, 2.4, 2],
      bell_note: 'G5',
      jobs: ['The show starts'],
    },
    square: {
      id: 'square',
      label: 'Square',
      target_id: 'clock_tower',
      approach_node_id: 'sq_center',
      stand_spot: [0, 0, 4.5],
      camera_spot: [0, 9.5, 28],
      camera_look_at: [0, 8.6, 0],
      bell_note: 'A5',
      jobs: ['The street lamps come on'],
    },
    owl_tree: {
      id: 'owl_tree',
      label: 'Owl Tree',
      target_id: 'owl_perch',
      approach_node_id: 'owl_perch',
      stand_spot: [-24, 0, 9],
      camera_spot: [-29, 3.5, 1],
      camera_look_at: [-25.2, 2.5, 9.4],
      bell_note: 'B5',
      jobs: ['The owl goes to bed', 'The owl gets up'],
    },
  },
  lamps: [
    [-6.5, 0, -4.5],
    [6.5, 0, -4.5],
    [-6.5, 0, 7.5],
    [6.5, 0, 7.5],
  ],
  props: [
    prop('duck pond', [-26.6, 0, -1], 0, 0.9, 'box', '#4c80a8', [5, 0.2, 4]),
    prop('duck', [-26, 0.12, -0.4], 70, 2, 'ball', '#f0e6cf', [0.5, 0.6, 0.8]),
    prop('duck', [-27.4, 0.12, -1.3], 130, 2, 'ball', '#f0e6cf', [0.5, 0.6, 0.8]),
    prop('football goal', [-24.3, 0, 5.5], 90, 1.1, 'box', '#f4f1e8', [0.2, 2, 3.4]),
    prop('football goal', [-15.7, 0, 5.5], -90, 1.1, 'box', '#f4f1e8', [0.2, 2, 3.4]),
    prop('oak', [-26.8, 0, 10], 0, 0.6, 'cone', '#4d7a3a', [4.5, 6, 4.5]),
    prop('owl', [-25, 1.8, 8.2], 180, 3, 'ball', '#8a6b4a', [0.8, 1.2, 0.8]),
    prop('ferry', [-6.4, -0.1, 16.2], 90, 0.28, 'box', '#c9543c', [7, 1.6, 2.6]),
    prop('steam train', [20.8, 0.05, 9.4], 90, 0.8, 'box', '#2f6a4e', [4.8, 2.6, 2]),
  ],
}
