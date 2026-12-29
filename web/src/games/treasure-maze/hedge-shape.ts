// The hedge as shapes and places, with nothing of the engine in it: one body running through every hedge cell, and leafy
// sprigs all over it. Everything is worked out from where it is in the world, so nothing starts or stops at the edge of a cell.
import { type MeshData, packed } from '../../engine/mesh-data'

/** Hedge where true; `[x][z]` counts cells from the low corner. */
export type Walls = (column: number, row: number) => boolean

export function random(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

const hash = (x: number, z: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/** Smooth noise from 0 to 1. */
export function noise(x: number, z: number): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)]
  const ease = (t: number) => t * t * (3 - 2 * t)
  const [fx, fz] = [ease(x - ix), ease(z - iz)]
  const top = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * fx
  const bottom = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * fx
  return top + (bottom - top) * fz
}

/** How tall the hedge stands here when it is deep enough to stand at all. */
export const tallness = (x: number, z: number) => 0.56 + 0.34 * noise(x * 0.9 + 3, z * 0.9) + 0.14 * noise(x * 2.7, z * 2.7 + 7)

/** How far inside the hedge a point is, in cells; 0 on a path. `x` and `z` run over `side` cells from 0. */
export function inside(walls: Walls, x: number, z: number): number {
  const [column, row] = [Math.floor(x), Math.floor(z)]
  if (!walls(column, row)) return 0
  let near = 1
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      if (walls(column + dx, row + dz)) continue
      const across = Math.max(column + dx - x, 0, x - (column + dx + 1))
      const along = Math.max(row + dz - z, 0, z - (row + dz + 1))
      near = Math.min(near, Math.hypot(across, along))
    }
  }
  return near
}

/** The height of the hedge's body: a rounded shoulder, and a wandering edge so no side is straight. */
export function height(walls: Walls, x: number, z: number): number {
  const deep = inside(walls, x, z) - 0.1 * noise(x * 4.3, z * 4.3)
  if (deep <= 0) return 0
  const up = Math.min(1, deep / 0.24)
  // Lumpy, as a clipped bush grows back: knuckles a third of a cell across and smaller ones on them.
  const lumps = 0.72 + 0.4 * noise(x * 3.3 + 11, z * 3.3) + 0.16 * noise(x * 8.1, z * 8.1 + 5)
  return tallness(x, z) * Math.sqrt(up * (2 - up)) * 0.86 * lumps
}

/** Where a point of the clipped shape really is: pushed in and out, more the higher it is, so no side is flat or upright.
 * The leaves go by this too, so they stay on the body. */
export function warp(x: number, y: number, z: number): [number, number, number] {
  const push = Math.min(1, y * 3) * 0.16
  return [x + (noise(x * 2.9 + y * 4.1, z * 2.9 + 13) - 0.5) * push, y, z + (noise(x * 2.9 + 29, z * 2.9 + y * 4.1) - 0.5) * push]
}

const DARK = [0.012, 0.045, 0.01] as const
const LIGHT = [0.035, 0.11, 0.022] as const
const STEPS = 10

/** The dark inside of the hedge, which the leaves grow on. Placed with cell (0, 0)'s low corner at `origin`. */
export function body(walls: Walls, side: number, origin: number): MeshData {
  const out = { positions: [] as number[], normals: [] as number[], colours: [] as number[], indices: [] as number[] }
  const across = side * STEPS
  const heights = new Float32Array((across + 1) ** 2)
  for (let i = 0; i <= across; i += 1) {
    for (let j = 0; j <= across; j += 1) heights[i * (across + 1) + j] = height(walls, i / STEPS, j / STEPS)
  }
  const at = (i: number, j: number) => heights[Math.max(0, Math.min(across, i)) * (across + 1) + Math.max(0, Math.min(across, j))]!
  for (let i = 0; i <= across; i += 1) {
    for (let j = 0; j <= across; j += 1) {
      const [x, z] = [i / STEPS, j / STEPS]
      const [wx, wy, wz] = warp(x, at(i, j), z)
      out.positions.push(origin + wx, wy, origin + wz)
      const [nx, nz] = [(at(i - 1, j) - at(i + 1, j)) * (STEPS / 2), (at(i, j - 1) - at(i, j + 1)) * (STEPS / 2)]
      const long = Math.hypot(nx, 1, nz)
      out.normals.push(nx / long, 1 / long, nz / long)
      // Blotched, as more leaves seen deeper in would be.
      const share = Math.min(1, noise(x * 9, z * 9) * noise(x * 3.5, z * 3.5) * 2.2) * Math.min(1, at(i, j))
      out.colours.push(...DARK.map((dark, c) => dark + (LIGHT[c]! - dark) * share), 1)
    }
  }
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < across; j += 1) {
      const a = i * (across + 1) + j
      const [b, c, d] = [a + across + 1, a + across + 2, a + 1]
      if (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1) === 0) continue
      out.indices.push(a, b, c, a, c, d)
    }
  }
  return packed(out)
}

/** Metres of the hedge one repeat of its foliage texture covers: three sprigs across. */
export const TILE = 0.8

/** The same body ready for a texture of leaves: each triangle mapped from whichever way it most faces, so none is stretched,
 * and its colours only a little shade and light, as the leaves' own are in the texture. */
export function textured({ positions, normals, indices }: MeshData): MeshData {
  const out = { positions: new Float32Array(indices.length * 3), normals: new Float32Array(indices.length * 3) }
  const colours = new Float32Array(indices.length * 4)
  const uvs = new Float32Array(indices.length * 2)
  for (let first = 0; first < indices.length; first += 3) {
    const [a, b, c] = [0, 1, 2].map(k => indices[first + k]! * 3) as [number, number, number]
    const edge = (from: number, to: number) => [0, 1, 2].map(k => positions[to + k]! - positions[from + k]!) as [number, number, number]
    const [ux, uy, uz] = edge(a, b)
    const [vx, vy, vz] = edge(a, c)
    const face = [Math.abs(uy * vz - uz * vy), Math.abs(uz * vx - ux * vz), Math.abs(ux * vy - uy * vx)]
    const axis = face.indexOf(Math.max(...face))
    for (const [k, vertex] of [a, b, c].entries()) {
      const at = first + k
      const [x, y, z] = [positions[vertex]!, positions[vertex + 1]!, positions[vertex + 2]!]
      out.positions.set([x, y, z], at * 3)
      out.normals.set([normals[vertex]!, normals[vertex + 1]!, normals[vertex + 2]!], at * 3)
      uvs.set(axis === 1 ? [x / TILE, z / TILE] : axis === 0 ? [z / TILE, -y / TILE] : [x / TILE, -y / TILE], at * 2)
      // Darker toward the ground, and blotched over a longer way than the texture repeats, which hides that it does.
      const shade = (0.45 + 0.55 * Math.min(1, y * 1.8)) * (0.75 + 0.45 * noise(x * 1.7, z * 1.7 + y * 2))
      colours.set([shade, shade, shade, 1], at * 4)
    }
  }
  return { ...out, colours, uvs, indices: Uint32Array.from(indices, (_, n) => n) }
}

/** Where one sprig grows: metres, which way it leans out, how it is turned, and how big. */
export type Sprig = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly out: readonly [number, number, number]
  readonly spin: number
  readonly size: number
}

/** Sprigs over the top and down every side that faces a path. */
export function sprigs(walls: Walls, side: number, origin: number): Sprig[] {
  const found: Sprig[] = []
  for (let column = 0; column < side; column += 1) {
    for (let row = 0; row < side; row += 1) {
      if (!walls(column, row)) continue
      const next = random(column * 7919 + row * 104729 + 17)
      const grow = (x: number, y: number, z: number, out: Sprig['out'], size: number) => {
        const [wx, wy, wz] = warp(x, y, z)
        found.push({ x: origin + wx, y: wy, z: origin + wz, out, spin: next() * Math.PI * 2, size })
      }
      // The top: a jittered grid, so there are no bare patches and no rows.
      for (let i = 0; i < 5; i += 1) {
        for (let j = 0; j < 5; j += 1) {
          const [x, z] = [column + (i + next()) / 5, row + (j + next()) / 5]
          const y = height(walls, x, z)
          if (y < 0.2) continue
          grow(x, y - 0.04 + 0.07 * next(), z, [(next() - 0.5) * 0.7, 1, (next() - 0.5) * 0.7], 0.75 + 0.7 * next())
        }
      }
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (walls(column + dx, row + dz)) continue
        for (let i = 0; i < 6; i += 1) {
          for (let level = 0; level < 5; level += 1) {
            const along = (i + next()) / 6
            // At the face of the body, some standing proud of it.
            const back = 0.03 + 0.09 * next()
            const x = column + (dx === 0 ? along : dx > 0 ? 1 - back : back)
            const z = row + (dz === 0 ? along : dz > 0 ? 1 - back : back)
            const y = ((level + next()) / 5) * tallness(x, z) * 0.82
            grow(x, y, z, [dx, 0.35 + next() * 0.5, dz], 0.7 + 0.6 * next())
          }
        }
      }
    }
  }
  return found
}

/** The way a leaf facing this way is lit: as if it faced mostly skywards, so none turns black on its under side. Near and far
 * leaves both go by this, so the change from one to the other does not show. */
export function skylit(x: number, y: number, z: number): [number, number, number] {
  const [sx, sy, sz] = [x * 0.5, y * 0.5 + 0.8, z * 0.5]
  const long = Math.hypot(sx, sy, sz)
  return [sx / long, sy / long, sz / long]
}

/** A bunch of pointed leaves about `width` metres across, standing on the origin. Coarse ones have few, broader leaves. */
export function bunch(leaves: number, width: number, colours: readonly (readonly [number, number, number])[], seed: number): MeshData {
  const next = random(seed)
  const out = { positions: [] as number[], normals: [] as number[], colours: [] as number[], indices: [] as number[] }
  for (let leaf = 0; leaf < leaves; leaf += 1) {
    const turn = leaf * 2.4 + next()
    const lift = 0.15 + 1.1 * (leaf / leaves) + 0.3 * next()
    const long = width * (0.34 + 0.22 * next())
    const broad = long * (0.5 + 0.2 * next())
    const along = [Math.cos(turn) * Math.cos(lift), Math.sin(lift), Math.sin(turn) * Math.cos(lift)] as const
    const over = [-Math.sin(turn), 0, Math.cos(turn)] as const
    const up = [
      over[1] * along[2] - over[2] * along[1],
      over[2] * along[0] - over[0] * along[2],
      over[0] * along[1] - over[1] * along[0],
    ] as const
    const lit = skylit(up[0], up[1], up[2])
    const colour = colours[Math.floor(next() * colours.length)]!
    const shade = 0.75 + 0.5 * next()
    const first = out.positions.length / 3
    const foot = width * 0.1 * next()
    for (const [a, s] of [
      [0, 0],
      [0.45, 0.5],
      [1, 0],
      [0.45, -0.5],
    ] as const) {
      for (let k = 0; k < 3; k += 1) out.positions.push(along[k]! * (foot + a * long) + over[k]! * s * broad + (k === 1 ? width * 0.08 : 0))
      out.normals.push(...lit)
      out.colours.push(colour[0] * shade, colour[1] * shade, colour[2] * shade, 1)
    }
    // Both ways round, to be seen from either side.
    for (const corner of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) out.indices.push(first + corner)
  }
  return packed(out)
}

/** The matrices (column by column) that stand each sprig on the hedge, leaning `sway` radians in the wind at `seconds`. */
export function stand(sprigs: readonly Sprig[], into: Float32Array, seconds: number, sway = 0.07): Float32Array {
  for (const [n, { x, y, z, out, spin, size }] of sprigs.entries()) {
    const gust = sway * (0.5 + noise(x * 0.7 - seconds * 0.6, z * 0.7))
    const bend = Math.sin(seconds * 2.1 + x * 1.7 + z * 1.3 + spin) * gust
    let [ux, uy, uz] = [out[0] + bend, out[1], out[2] + bend * 0.6]
    const long = Math.hypot(ux, uy, uz)
    ;[ux, uy, uz] = [ux / long, uy / long, uz / long]
    // Two directions square to `up`, turned by `spin` about it.
    const [ax, ay, az] = Math.abs(ux) < 0.9 ? [1, 0, 0] : [0, 0, 1]
    let [rx, ry, rz] = [ay! * uz - az! * uy, az! * ux - ax! * uz, ax! * uy - ay! * ux]
    const r = Math.hypot(rx, ry, rz)
    ;[rx, ry, rz] = [rx / r, ry / r, rz / r]
    const [fx, fy, fz] = [ry * uz - rz * uy, rz * ux - rx * uz, rx * uy - ry * ux]
    const [c, s] = [Math.cos(spin), Math.sin(spin)]
    into.set(
      [
        (rx * c + fx * s) * size,
        (ry * c + fy * s) * size,
        (rz * c + fz * s) * size,
        0,
        ux * size,
        uy * size,
        uz * size,
        0,
        (fx * c - rx * s) * size,
        (fy * c - ry * s) * size,
        (fz * c - rz * s) * size,
        0,
        x,
        y,
        z,
        1,
      ],
      n * 16,
    )
  }
  return into
}
