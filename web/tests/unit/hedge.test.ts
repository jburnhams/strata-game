// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import type { BlockScene, ModelOptions } from '../../src/engine'
import { type MeshData, readGlb } from '../../src/engine/mesh-data'
import { plantHedge } from '../../src/games/treasure-maze/hedge'
import { body, bunch, height, inside, random, sprigs, stand, textured, TILE, type Walls } from '../../src/games/treasure-maze/hedge-shape'

/** A triangle under a node that moves, turns and stretches it, with a child that has nothing to draw. */
function glb(options: { plain?: boolean; bytes?: boolean; long?: boolean } = {}): ArrayBuffer {
  const floats = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])
  const colours = options.bytes ? new Uint8Array([255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 0]) : new Uint8Array(12)
  const indices = options.long ? new Uint32Array([0, 1, 2]) : new Uint16Array([0, 1, 2, 0])
  const binary = new Uint8Array(floats.byteLength + colours.byteLength + indices.byteLength)
  binary.set(new Uint8Array(floats.buffer))
  binary.set(colours, floats.byteLength)
  binary.set(new Uint8Array(indices.buffer), floats.byteLength + colours.byteLength)
  const json = {
    scenes: [{ nodes: [0] }],
    nodes: options.plain
      ? [{ mesh: 0 }]
      : [{ mesh: 0, translation: [0, 0, 5], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [2, 2, 2], children: [1] }, {}],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, ...(options.plain ? {} : { COLOR_0: 2 }) },
            indices: 3,
            ...(options.plain ? {} : { material: 0 }),
          },
        ],
      },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 1, 1, 1] } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 0, byteOffset: 36, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5121, count: 3, type: 'VEC4', normalized: true },
      { bufferView: 2, componentType: options.long ? 5125 : 5123, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [{}, { byteOffset: 72, byteStride: 4 }, { byteOffset: 84 }],
  }
  let text = JSON.stringify(json)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const file = new Uint8Array(28 + text.length + binary.length)
  const view = new DataView(file.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(12, text.length, true)
  file.set(new TextEncoder().encode(text), 20)
  file.set(binary, 28 + text.length)
  return file.buffer
}

describe('readGlb', () => {
  it('reads positions through their node and colours them', () => {
    const mesh = readGlb(glb({ bytes: true }))
    expect(Array.from(mesh.positions.slice(0, 3), v => Math.round(v) + 0)).toEqual([0, 2, 5])
    expect(Array.from(mesh.colours.slice(0, 4))).toEqual([0.5, 0, 0, 1])
    expect([...mesh.indices]).toEqual([0, 1, 2])
    expect(Array.from(readGlb(glb({ plain: true })).colours.slice(0, 4))).toEqual([1, 1, 1, 1])
    expect([...readGlb(glb({ long: true })).indices]).toEqual([0, 1, 2])
  })
  it('refuses what is not one', () => {
    expect(() => readGlb(new ArrayBuffer(32))).toThrow('not a .glb')
  })
})

// A ring of hedge round one open cell.
const walls: Walls = (x, z) => x >= 0 && z >= 0 && x < 3 && z < 3 && !(x === 1 && z === 1)

describe('the shape of the hedge', () => {
  it('stands only on hedge cells, and runs on from one to the next', () => {
    expect(inside(walls, 1.5, 1.5)).toBe(0)
    expect(height(walls, 1.5, 1.5)).toBe(0)
    expect(height(walls, 1, 0.5)).toBeGreaterThan(0.3)
    expect(body(walls, 3, -1.5).indices.length).toBeGreaterThan(0)
  })
  it('maps a texture onto the body from whichever way each triangle faces, without stretching', () => {
    const plain = body(walls, 3, -1.5)
    const mapped = textured(plain)
    expect(mapped.indices).toHaveLength(plain.indices.length)
    expect(mapped.uvs).toHaveLength(plain.indices.length * 2)
    // No edge is longer on the texture than in the world, and hardly any much shorter.
    let squashed = 0
    for (let first = 0; first < mapped.indices.length; first += 3) {
      const [a, b] = [first, first + 1]
      const world = Math.hypot(...[0, 1, 2].map(k => mapped.positions[b * 3 + k]! - mapped.positions[a * 3 + k]!))
      const flat = TILE * Math.hypot(mapped.uvs![b * 2]! - mapped.uvs![a * 2]!, mapped.uvs![b * 2 + 1]! - mapped.uvs![a * 2 + 1]!)
      expect(flat).toBeLessThanOrEqual(world + 1e-5)
      if (flat < world * 0.5) squashed += 1
    }
    expect(squashed / (mapped.indices.length / 3)).toBeLessThan(0.05)
  })
  it('is lumpy, not one smooth height', () => {
    const across = Array.from({ length: 40 }, (_, n) => height(walls, 0.5, 0.3 + n * 0.06))
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.1)
  })
  it('grows sprigs the same way each time, over the top and facing the path', () => {
    const grown = sprigs(walls, 3, -1.5)
    expect(grown.length).toBeGreaterThan(200)
    expect(grown).toEqual(sprigs(walls, 3, -1.5))
    expect(random(0)()).toBeGreaterThan(0)
  })
  it('makes bunches of leaves and sways them in the wind', () => {
    expect(bunch(5, 0.2, [[0, 1, 0]], 3).indices).toHaveLength(5 * 12)
    const grown = sprigs(walls, 3, -1.5).slice(0, 2)
    const still = [...stand(grown, new Float32Array(32), 0)]
    expect([...stand(grown, new Float32Array(32), 1)]).not.toEqual(still)
    expect(still.every(Number.isFinite)).toBe(true)
  })
})

describe('plantHedge', () => {
  afterEach(() => vi.unstubAllGlobals())

  function fakeScene() {
    const drawn: { mesh: MeshData; moved: ReturnType<typeof vi.fn> }[] = []
    const entity = { isDestroyed: false }
    const dress = vi.fn()
    const block = () => ({ entity, place: vi.fn(), turn: vi.fn(), pose: vi.fn(), dress })
    const scene = {
      add: vi.fn(block),
      surface: vi.fn(block),
      scatter: vi.fn((mesh: MeshData) => {
        const moved = vi.fn()
        drawn.push({ mesh, moved })
        return { moved }
      }),
      // No model to be had: the plain shapes stand in.
      model: vi.fn((_url: string, { instead }: ModelOptions) => {
        const made = block()
        instead(made as never)
        return made
      }),
    }
    return { scene: scene as unknown as BlockScene, drawn, entity, mocks: scene, dress }
  }
  const settle = () => new Promise(done => setTimeout(done, 0))
  const grid = ['#####', '#...#', '#.#.#', '#...#', '#####']

  it('draws every kind with Etch’s sprigs, or with its own when there are none', async () => {
    let calls = 0
    vi.stubGlobal('fetch', () => {
      calls += 1
      if (calls === 1) return Promise.reject(new Error('no Etch'))
      return Promise.resolve(calls === 2 ? new Response('', { status: 404 }) : new Response(glb()))
    })
    const { scene, drawn } = fakeScene()
    const hedge = plantHedge(scene, grid)
    hedge.live(0.01) // nothing is drawn yet, and nothing minds
    await settle()
    expect(drawn.length).toBeGreaterThan(3)
    for (let n = 0; n < 40; n += 1) hedge.live(0.1)
    hedge.live(0.001) // too soon after the last to move the leaves again
    for (const { moved } of drawn) expect(moved).toHaveBeenCalled()
  })

  it('dresses the body in Etch’s foliage once both its maps have come', async () => {
    // jsdom reads no pictures: a one pixel one stands in for the file.
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 1, height: 1, close: vi.fn() }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width = 1
        height = 1
        getContext = () => ({ drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) })
      },
    )
    const asked: string[] = []
    vi.stubGlobal('fetch', (url: URL) => {
      if (!url.pathname.endsWith('canopy.png')) return Promise.resolve(new Response('', { status: 404 }))
      asked.push(url.search)
      return Promise.resolve(new Response('picture'))
    })
    const { scene, dress } = fakeScene()
    plantHedge(scene, grid)
    await settle()
    expect(asked).toHaveLength(2)
    expect(asked[1]).toContain('normals=true')
    expect(dress).toHaveBeenCalledWith(
      expect.objectContaining({ uvs: expect.any(Float32Array) }),
      expect.objectContaining({ relief: expect.objectContaining({ width: 1 }) }),
    )
  })

  it('leaves the body plain when Etch has no foliage to give', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 404 })))
    const { scene, dress } = fakeScene()
    plantHedge(scene, grid)
    await settle()
    expect(dress).not.toHaveBeenCalled()
  })

  it('has nothing to sway in a maze with no hedge', () => {
    const { scene } = fakeScene()
    expect(() => plantHedge(scene, ['.']).live(1)).not.toThrow()
  })

  it('draws nothing more once the level has been left', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 1, height: 1, close: vi.fn() }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext = () => ({ drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) })
      },
    )
    vi.stubGlobal('fetch', (url: URL) =>
      Promise.resolve(url.pathname.endsWith('canopy.png') ? new Response('picture') : new Response('', { status: 404 })),
    )
    const { scene, entity, mocks, dress } = fakeScene()
    plantHedge(scene, grid)
    entity.isDestroyed = true
    await settle()
    expect(mocks.scatter).not.toHaveBeenCalled()
    expect(dress).not.toHaveBeenCalled()
  })
})
