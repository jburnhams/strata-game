// Geometry as plain arrays, for scenery that is drawn many times over: made in code, or read out of one of Etch's `.glb` files
// so that its parts can be instanced (a loaded `Model` cannot be).

export type MeshData = {
  readonly positions: Float32Array
  readonly normals: Float32Array
  /** Four to a vertex, linear light. */
  readonly colours: Float32Array
  readonly indices: Uint32Array
  /** Two to a vertex: where on a texture, 1 being once across it. */
  readonly uvs?: Float32Array
}

type Gltf = {
  readonly scene?: number
  readonly scenes: readonly { readonly nodes: readonly number[] }[]
  readonly nodes: readonly {
    readonly mesh?: number
    readonly children?: readonly number[]
    readonly translation?: readonly number[]
    readonly rotation?: readonly number[]
    readonly scale?: readonly number[]
  }[]
  readonly meshes: readonly {
    readonly primitives: readonly { readonly attributes: Record<string, number>; readonly indices: number; readonly material?: number }[]
  }[]
  readonly materials?: readonly { readonly pbrMetallicRoughness?: { readonly baseColorFactor?: readonly number[] } }[]
  readonly accessors: readonly {
    readonly bufferView: number
    readonly byteOffset?: number
    readonly componentType: number
    readonly count: number
    readonly type: string
    readonly normalized?: boolean
  }[]
  readonly bufferViews: readonly { readonly byteOffset?: number; readonly byteStride?: number }[]
}

const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
/** Bytes, and what a normalised one is divided by. */
const KINDS: Record<number, readonly [bytes: number, most: number]> = {
  5121: [1, 255],
  5123: [2, 65535],
  5125: [4, 4294967295],
  5126: [4, 1],
}

type Vec = [number, number, number]

/** Turns `v` by the quaternion `q`. */
function turned([x, y, z]: Vec, [qx, qy, qz, qw]: readonly number[]): Vec {
  const tx = 2 * (qy! * z - qz! * y)
  const ty = 2 * (qz! * x - qx! * z)
  const tz = 2 * (qx! * y - qy! * x)
  return [x + qw! * tx + qy! * tz - qz! * ty, y + qw! * ty + qz! * tx - qx! * tz, z + qw! * tz + qx! * ty - qy! * tx]
}

/** All of a `.glb` as one mesh, each vertex coloured by its material and its own colour. Textures are not read. */
export function readGlb(file: ArrayBuffer): MeshData {
  const view = new DataView(file)
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb')
  const length = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length))) as Gltf
  const binary = 28 + length

  const read = (index: number): { values: number[]; width: number } => {
    const accessor = json.accessors[index]!
    const from = json.bufferViews[accessor.bufferView]!
    const width = WIDTH[accessor.type]!
    const [bytes, most] = KINDS[accessor.componentType]!
    const stride = from.byteStride ?? width * bytes
    const start = binary + (from.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    const values: number[] = []
    for (let i = 0; i < accessor.count; i += 1) {
      for (let k = 0; k < width; k += 1) {
        const at = start + i * stride + k * bytes
        if (accessor.componentType === 5126) values.push(view.getFloat32(at, true))
        else {
          const whole = bytes === 1 ? view.getUint8(at) : bytes === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
          values.push(accessor.normalized ? whole / most : whole)
        }
      }
    }
    return { values, width }
  }

  const out = { positions: [] as number[], normals: [] as number[], colours: [] as number[], indices: [] as number[] }
  const visit = (index: number, above: (point: Vec, direction: boolean) => Vec) => {
    const node = json.nodes[index]!
    const here = (point: Vec, direction: boolean): Vec => {
      let [x, y, z] = point
      if (node.scale) [x, y, z] = [x * node.scale[0]!, y * node.scale[1]!, z * node.scale[2]!]
      if (node.rotation) [x, y, z] = turned([x, y, z], node.rotation)
      if (node.translation && !direction) [x, y, z] = [x + node.translation[0]!, y + node.translation[1]!, z + node.translation[2]!]
      return above([x, y, z], direction)
    }
    for (const primitive of node.mesh === undefined ? [] : json.meshes[node.mesh]!.primitives) {
      const first = out.positions.length / 3
      const positions = read(primitive.attributes['POSITION']!).values
      const normals = read(primitive.attributes['NORMAL']!).values
      const own = primitive.attributes['COLOR_0'] === undefined ? null : read(primitive.attributes['COLOR_0'])
      const base = json.materials?.[primitive.material ?? -1]?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1]
      for (let v = 0; v < positions.length / 3; v += 1) {
        out.positions.push(...here([positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!], false))
        out.normals.push(...here([normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!], true))
        for (let c = 0; c < 3; c += 1) out.colours.push(base[c]! * (own ? own.values[v * own.width + c]! : 1))
        out.colours.push(1)
      }
      for (const i of read(primitive.indices).values) out.indices.push(first + i)
    }
    for (const child of node.children ?? []) visit(child, here)
  }
  for (const root of json.scenes[json.scene ?? 0]!.nodes) visit(root, point => point)
  return packed(out)
}

export function packed(mesh: {
  readonly positions: readonly number[]
  readonly normals: readonly number[]
  readonly colours: readonly number[]
  readonly indices: readonly number[]
}): MeshData {
  return {
    positions: new Float32Array(mesh.positions),
    normals: new Float32Array(mesh.normals),
    colours: new Float32Array(mesh.colours),
    indices: new Uint32Array(mesh.indices),
  }
}
