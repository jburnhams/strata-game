// A living hedge grown over the wall cells of a grid: one continuous noisy body, covered in instanced leaf clumps.
import { type App, createMaterialAsset, InstancedMeshRenderer, MeshAsset, Mat4, pbrMaterialDefinition, Quat, Vec3 } from '@ignifx/core'

type V = [number, number, number]
type Mesh = { p: number[]; n: number[]; i: number[] }
const mesh = (): Mesh => ({ p: [], n: [], i: [] })
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1))

function random(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
/** Smooth noise in [0, 1], a function of place only, so neighbouring cells meet without a seam. */
function noise(x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [x - ix, y - iy]
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)]
  const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * u
  const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * u
  return a + (b - a) * v
}

function triangle(m: Mesh, a: V, b: V, c: V, na: V, nb: V, nc: V) {
  const at = m.p.length / 3
  m.p.push(...a, ...b, ...c)
  m.n.push(...na, ...nb, ...nc)
  m.i.push(at, at + 1, at + 2)
}
/** Seen from both sides, lit as facing `n`. */
function blade(m: Mesh, a: V, b: V, c: V, n: V) {
  triangle(m, a, b, c, n, n, n)
  triangle(m, a, c, b, n, n, n)
}

/** A sprig of leaves standing out from the origin along +y. */
function sprig(seed: number, leaves: number, long: number, wide: number): Mesh {
  const r = random(seed)
  const m = mesh()
  for (let k = 0; k < leaves; k += 1) {
    const turn = (k / leaves) * Math.PI * 2 + r()
    const lift = 0.25 + r() * 0.9
    const along = norm([Math.cos(turn), lift, Math.sin(turn)])
    const side = norm(cross(along, [0, 1, 0]))
    const up = norm(cross(side, along))
    const tip = mul(along, long * (0.7 + r() * 0.5))
    const mid = add(mul(tip, 0.45), mul(up, 0.012))
    const [l, rt] = [add(mid, mul(side, wide)), add(mid, mul(side, -wide))]
    const n = norm(add(up, [0, 0.6, 0]))
    blade(m, [0, 0, 0], l, tip, n)
    blade(m, [0, 0, 0], tip, rt, n)
  }
  return m
}
/** Five petals facing +y. */
function flower(): Mesh {
  const m = mesh()
  for (let k = 0; k < 5; k += 1) {
    const at = (a: number, d: number): V => [Math.cos(a) * d, 0.03, Math.sin(a) * d]
    const a = (k / 5) * Math.PI * 2
    blade(m, [0, 0.02, 0], at(a - 0.55, 0.05), at(a, 0.075), [0, 1, 0])
    blade(m, [0, 0.02, 0], at(a, 0.075), at(a + 0.55, 0.05), [0, 1, 0])
  }
  return m
}
/** An octahedron, for berries, flower hearts and small creatures' parts. */
function bead(radius: number): Mesh {
  const m = mesh()
  const c: V[] = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]]
  for (let k = 0; k < 4; k += 1) {
    const [a, b] = [c[k]!, c[(k + 1) % 4]!]
    for (const top of [1, -1]) {
      const t: V = [0, top, 0]
      const [p, q] = top > 0 ? [a, b] : [b, a]
      triangle(m, mul(p, radius), mul(t, radius), mul(q, radius), p, t, q)
    }
  }
  return m
}

export type Ground = { readonly wall: (x: number, z: number) => boolean; readonly width: number; readonly depth: number }

const RES = 6 // quads across a cell

/** The hedge's body: the union of the wall cells, pulled in and roughened. `x`, `z` are in cells from the corner. */
function body(g: Ground, origin: V) {
  const [w, d] = [g.width * RES, g.depth * RES]
  const solid = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < d && g.wall(Math.floor(i / RES), Math.floor(j / RES))
  const height = (x: number, z: number) => 0.62 + 0.3 * noise(x * 0.9, z * 0.9) + 0.1 * noise(x * 3.1, z * 3.1)
  // A grid corner, drawn in from the edge when it lies on the outline.
  const corner = (i: number, j: number): [x: number, z: number, edge: boolean] => {
    let [ix, iz, out] = [0, 0, 0]
    for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      if (solid(i + di, j + dj)) continue
      out += 1
      ix -= di + 0.5
      iz -= dj + 0.5
    }
    const [x, z] = [i / RES, j / RES]
    if (!out) return [x, z, false]
    const inset = 0.07 + 0.12 * noise(x * 1.7 + 9, z * 1.7 + 4)
    const [nx, , nz] = norm([ix, 0, iz])
    return [x + nx * inset, z + nz * inset, true]
  }
  const m = mesh()
  const faces: number[] = []
  const at = (x: number, y: number, z: number): V => [origin[0] + x, y, origin[2] - z]
  // Both faces, lit and leafed as facing `out`, whichever way round the corners come.
  const quad = (a: V, b: V, c: V, e: V, out: V) => {
    let n = norm(cross(sub(b, a), sub(c, a)))
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) [n, b, e] = [mul(n, -1), e, b]
    triangle(m, a, b, c, n, n, n)
    triangle(m, a, c, e, n, n, n)
    faces.push(m.i.length - 6, m.i.length - 3)
    blade(m, a, c, b, n)
    blade(m, a, e, c, n)
  }
  for (let j = 0; j < d; j += 1) {
    for (let i = 0; i < w; i += 1) {
      if (!solid(i, j)) continue
      const [p00, p10, p11, p01] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]
      const top = ([x, z, edge]: [number, number, boolean]) => at(x, height(x, z) - (edge ? 0.07 : 0), z)
      quad(top(p00), top(p10), top(p11), top(p01), [0, 1, 0])
      // The sides, where there is no hedge next door: belly out half way down.
      const sides: [boolean, typeof p00, typeof p00, V][] = [
        [!solid(i, j - 1), p10, p00, [0, 0, 1]],
        [!solid(i + 1, j), p11, p10, [1, 0, 0]],
        [!solid(i, j + 1), p01, p11, [0, 0, -1]],
        [!solid(i - 1, j), p00, p01, [-1, 0, 0]],
      ]
      for (const [open, a, b, out] of sides) {
        if (!open) continue
        const low = ([x, z]: [number, number, boolean]) => at(x, 0, z)
        quad(top(a), low(a), low(b), top(b), out)
      }
    }
  }
  return { mesh: m, faces }
}

/** Points scattered evenly over a mesh, with the way the surface faces there. */
function scatter(m: Mesh, faces: readonly number[], each: number, r: () => number): { at: V; up: V }[] {
  const out: { at: V; up: V }[] = []
  const vertex = (k: number): V => [m.p[k * 3]!, m.p[k * 3 + 1]!, m.p[k * 3 + 2]!]
  for (const t of faces) {
    const [a, b, c] = [vertex(m.i[t]!), vertex(m.i[t + 1]!), vertex(m.i[t + 2]!)]
    const face = cross(sub(b, a), sub(c, a))
    const n: V = [m.n[m.i[t]! * 3]!, m.n[m.i[t]! * 3 + 1]!, m.n[m.i[t]! * 3 + 2]!]
    let count = (Math.hypot(...face) / 2) * each
    while (count > 0) {
      if (count < 1 && r() > count) break
      count -= 1
      let [u, v] = [r(), r()]
      if (u + v > 1) [u, v] = [1 - u, 1 - v]
      out.push({ at: add(a, add(mul(sub(b, a), u), mul(sub(c, a), v))), up: n })
    }
  }
  return out
}

export function growHedge(app: App, ground: Ground, origin: V, seed: number) {
  const r = random(seed)
  const { mesh: core, faces } = body(ground, origin)
  const linear = (hex: string): V =>
    [1, 3, 5].map(k => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2) as V
  let made = 0
  const show = (name: string, m: Mesh, spots: { at: V; up: V; size: number; colour: string }[], rough = 0.75, glow = 0) => {
    if (!spots.length) return
    made += 1
    const asset = MeshAsset.fromData(app, `${name}-${made}`, { positions: new Float32Array(m.p), normals: new Float32Array(m.n), indices: new Uint32Array(m.i) })
    const paint = createMaterialAsset(
      app,
      pbrMaterialDefinition({ name: `${name}-${made}`, baseColor: { r: 1, g: 1, b: 1, a: 1 }, roughness: rough, metallic: 0, emissive: { r: glow, g: glow, b: glow, a: 1 } }),
      [],
    )
    const entity = app.world.createEntity(name)
    const drawn = entity.addComponent(InstancedMeshRenderer, { mesh: asset, capacity: spots.length })
    drawn.materials = [paint]
    drawn.castShadows = name === 'core'
    const matrices = new Float32Array(spots.length * 16)
    const colours = new Float32Array(spots.length * 4)
    const q = new Quat()
    const spin = new Quat()
    const out = new Mat4()
    spots.forEach((s, k) => {
      const axis = norm(cross([0, 1, 0], s.up))
      const angle = Math.acos(Math.max(-1, Math.min(1, s.up[1])))
      const half = Math.sin(angle / 2)
      q.set(axis[0] * half, axis[1] * half, axis[2] * half, Math.cos(angle / 2))
      const turn = name === 'core' ? 0 : r() * Math.PI
      spin.set(0, Math.sin(turn), 0, Math.cos(turn))
      q.multiply(spin)
      Mat4.composeToRef(new Vec3(...s.at), q, new Vec3(s.size, s.size, s.size), out)
      matrices.set(out.elements, k * 16)
      colours.set([...linear(s.colour), 1], k * 4)
    })
    drawn.setMatrices(matrices, spots.length)
    drawn.setColors(colours)
  }

  show('core', core, [{ at: [0, 0, 0], up: [0, 1, 0], size: 1, colour: '#2f5a27' }], 0.95)

  // Patches of a kind, so the colour drifts along the hedge and is not sprinkled.
  const kinds = [
    { m: sprig(3, 6, 0.1, 0.035), colours: ['#4f8f2f', '#5da035', '#43802a', '#6aab3c'] }, // box
    { m: sprig(11, 4, 0.14, 0.055), colours: ['#2f6b2c', '#3b7d33', '#27602a'] }, // broad and dark
    { m: sprig(23, 7, 0.12, 0.022), colours: ['#8fbf3f', '#a9c94a', '#7db53a'] }, // young willow
    { m: sprig(31, 5, 0.11, 0.042), colours: ['#b5722c', '#c9902f', '#9c5526'] }, // copper
  ]
  const spots = scatter(core, faces, 190, r)
  const byKind: { at: V; up: V; size: number; colour: string }[][] = kinds.map(() => [])
  for (const s of spots) {
    const patch = noise(s.at[0] * 1.4 + 3, s.at[2] * 1.4 + s.at[1] * 2)
    const copper = noise(s.at[0] * 0.8 + 40, s.at[2] * 0.8 + 17)
    const kind = copper > 0.8 ? 3 : patch < 0.38 ? 1 : patch > 0.66 ? 2 : 0
    const colours = kinds[kind]!.colours
    const up = norm(add(s.up, [(r() - 0.5) * 0.8, 0.25, (r() - 0.5) * 0.8]))
    byKind[kind]!.push({ at: add(s.at, mul(s.up, r() * 0.04 - 0.01)), up, size: 0.6 + r() * 0.7, colour: colours[Math.floor(r() * colours.length)]! })
  }
  kinds.forEach((k, at) => show(`leaves-${at}`, k.m, byKind[at]!))

  const petals: { at: V; up: V; size: number; colour: string }[] = []
  const hearts: typeof petals = []
  const berries: typeof petals = []
  for (const s of scatter(core, faces, 45, r)) {
    const patch = noise(s.at[0] * 2.2 + 71, s.at[2] * 2.2 + s.at[1] * 3)
    const at = add(s.at, mul(s.up, 0.085))
    if (patch > 0.76) {
      const colour = noise(s.at[0] * 0.6, s.at[2] * 0.6 + 50) > 0.5 ? '#fff4f0' : '#f48fb1'
      const size = 0.55 + r() * 0.5
      petals.push({ at, up: s.up, size, colour })
      hearts.push({ at: add(at, mul(s.up, 0.02)), up: s.up, size, colour: '#ffca28' })
    } else if (patch < 0.17) berries.push({ at, up: s.up, size: 0.7 + r() * 0.6, colour: r() > 0.3 ? '#d32f2f' : '#7b1fa2' })
  }
  show('petals', flower(), petals, 0.6, 0.06)
  show('hearts', bead(0.018), hearts, 0.6)
  show('berries', bead(0.022), berries, 0.3)

  // A few robins sitting on top.
  const tops = scatter(core, faces, 0.12, r).filter(s => s.up[1] > 0.9)
  const part = (name: string, radius: number, off: V, colour: string) =>
    show(name, bead(radius), tops.map(s => ({ at: add(s.at, add(off, [0, 0.07, 0])), up: [0, 1, 0] as V, size: 1, colour })))
  part('robin-body', 0.095, [0, 0.04, 0], '#8d6e53')
  part('robin-breast', 0.066, [0, 0.03, -0.045], '#ff6d2e')
  part('robin-head', 0.058, [0, 0.13, -0.035], '#8d6e53')
  part('robin-beak', 0.018, [0, 0.12, -0.105], '#ffc107')
  part('robin-tail', 0.035, [0, 0.07, 0.11], '#5d4037')
}
