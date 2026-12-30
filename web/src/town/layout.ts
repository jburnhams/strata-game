// Shared 6-layer TownDocument types (mirroring `strata_python.model3d.town`), A* pathfinding, and the Turn the Day slice loader.
import { api, type WorldTurnTheDaySlice } from '../api'
import { canonicalToEnginePos, canonicalYawToEngineDeg } from '../engine/frames'
import { STATIC } from '../publish'
import turnTheDaySlice from './turn-the-day-slice.json'

export type GridSurface = 'grass' | 'cobble' | 'road' | 'water' | 'bridge' | 'park' | 'plaza' | 'sand' | 'cliff' | 'pitch'
export type ZoneKind = 'none' | 'residential' | 'commercial' | 'civic' | 'industrial' | 'park'
export type NetworkNodeKind = 'junction' | 'crossing' | 'stop' | 'door' | 'landing' | 'portal'
export type NetworkLinkKind = 'road' | 'footpath' | 'rail' | 'water' | 'bridge'
export type Vec3 = readonly [number, number, number]

export type GroundPatch = {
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

export type NetworkLink = {
  readonly id: string
  readonly start: string
  readonly end: string
  readonly kind: NetworkLinkKind
  readonly width_m: number
  readonly bidirectional: boolean
}

export type TownNetwork = {
  readonly nodes: readonly NetworkNode[]
  readonly links: readonly NetworkLink[]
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
export type TownFixture = {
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
  readonly patches: readonly GroundPatch[]
  readonly network: TownNetwork
  readonly buildings: readonly PlacedBuilding[]
  readonly places: Readonly<Record<string, TownPlace>>
  readonly lamps: readonly Vec3[]
  readonly fixtures: readonly TownFixture[]
}

type PathNode = Pick<NetworkNode, 'id' | 'x' | 'y' | 'z'>
type PathLink = Pick<NetworkLink, 'start' | 'end' | 'kind' | 'bidirectional'>
type PathNetwork = {
  readonly nodes: readonly PathNode[]
  readonly links: readonly PathLink[]
}

/** Shortest sequence of node IDs from `startId` to `goalId` via A*, or `[]` if unreachable. */
export function findPath(
  network: PathNetwork,
  startId: string,
  goalId: string,
  allowedKinds: readonly NetworkLinkKind[] = ['footpath', 'road', 'bridge'],
): string[] {
  const byId = new Map(network.nodes.map(node => [node.id, node]))
  if (!byId.has(startId) || !byId.has(goalId)) return []
  if (startId === goalId) return [startId]

  const allowed = new Set(allowedKinds)
  const adj = new Map<string, { id: string; cost: number }[]>()
  for (const node of network.nodes) adj.set(node.id, [])
  const dist = (a: PathNode, b: PathNode) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

  for (const link of network.links) {
    if (!allowed.has(link.kind)) continue
    const a = byId.get(link.start)
    const b = byId.get(link.end)
    if (!a || !b) continue
    const cost = dist(a, b)
    adj.get(link.start)!.push({ id: link.end, cost })
    if (link.bidirectional) adj.get(link.end)!.push({ id: link.start, cost })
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

const clean = (n: number) => (n === 0 ? 0 : n)
const toEngine = (pos: readonly [number, number, number]): Vec3 => {
  const [x, y, z] = canonicalToEnginePos(pos)
  return [clean(x), clean(y), clean(z)]
}
const toEngineYaw = (yawDeg: number) => clean(canonicalYawToEngineDeg(yawDeg))

/** Convert a canonical RH Y-up Market World slice into the engine's LH Y-up `TownDocument`. */
export function sliceToTownDocument(slice: WorldTurnTheDaySlice): TownDocument {
  const { town } = slice
  return {
    id: town.id,
    name: town.name,
    patches: town.grid.patches.map(patch => ({
      name: patch.name,
      surface: patch.surface,
      x: clean(-patch.x),
      z: clean(patch.z),
      width_m: patch.width_m,
      depth_m: patch.depth_m,
      y: clean(patch.y),
      zone: patch.zone,
    })),
    network: {
      nodes: town.network.nodes.map(node => {
        const [x, y, z] = toEngine([node.x, node.y, node.z])
        return { id: node.id, x, y, z, kind: node.kind }
      }),
      links: town.network.links.map(link => ({
        id: link.id,
        start: link.start,
        end: link.end,
        kind: link.kind,
        width_m: link.width_m,
        bidirectional: link.bidirectional,
      })),
    },
    buildings: town.buildings.map(b => {
      const style = slice.building_styles[b.id]!
      const [x, y, z] = toEngine([b.x, b.y, b.z])
      return {
        id: b.id,
        label: b.label,
        building_type: b.building_type,
        x,
        y,
        z,
        yaw_deg: toEngineYaw(b.yaw_deg),
        size_m: b.size_m as Vec3,
        wallColour: style.wall_colour,
        roofColour: style.roof_colour,
        asset: { etch_name: b.asset.etch_name!, variant: b.asset.variant },
        door_world: toEngine(b.door_world as Vec3),
        stand_spot: toEngine(b.stand_spot as Vec3),
        camera_spot: toEngine(b.camera_spot as Vec3),
        unlock_level: b.unlock_level,
      }
    }),
    places: Object.fromEntries(
      Object.entries(town.places).map(([id, place]) => [
        id,
        {
          id: place.id,
          label: place.label,
          target_id: place.target_id!,
          approach_node_id: place.approach_node_id!,
          stand_spot: toEngine(place.stand_spots[0]! as Vec3),
          camera_spot: toEngine(place.camera_spot! as Vec3),
          camera_look_at: toEngine(place.camera_look_at! as Vec3),
          bell_note: place.bell_note!,
          jobs: place.jobs,
        },
      ]),
    ),
    lamps: town.fixtures.filter(p => p.fixture_type === 'lamp').map(p => toEngine([p.x, p.y, p.z])),
    fixtures: town.fixtures
      .filter(p => p.fixture_type !== 'lamp')
      .map(p => {
        const meta = slice.fixture_meta[p.id]!
        return {
          etch_name: p.asset!.etch_name!,
          at: toEngine([p.x, p.y, p.z]),
          turn: toEngineYaw(p.yaw_deg),
          scale: meta.scale,
          plain: {
            shape: meta.plain.shape,
            colour: meta.plain.colour,
            size: meta.plain.size as Vec3,
          },
        }
      }),
  }
}

/** Synced read-only snapshot used by the static edition and as an offline fallback when the server is unreachable. */
export const TURN_THE_DAY_TOWN: TownDocument = sliceToTownDocument(turnTheDaySlice as unknown as WorldTurnTheDaySlice)

const SLICE_TIMEOUT_MS = 4000

/** Fetch the read-only *Turn the Day* slice from Market World (or return the synced snapshot in the static edition). */
export async function loadTurnTheDayTown(timeoutMs = SLICE_TIMEOUT_MS): Promise<TownDocument> {
  if (STATIC) return TURN_THE_DAY_TOWN
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return sliceToTownDocument(await api.get('/api/world/slices/turn-the-day', { signal: controller.signal }))
  } finally {
    clearTimeout(timer)
  }
}
