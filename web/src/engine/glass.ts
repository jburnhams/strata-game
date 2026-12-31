// A pane of thick glass in the lens's last step: what is well behind it is seen a little larger in the middle, and drawn in
// from outside, squeezed, at the sides. Only that: the thing made of glass, what is in it and what passes in front stay as
// they are, told apart by how far off each dot is.
//
// Plain WebGPU, as Lite's own effect passes make their target afresh, and here the target is the engine's picture.

/** A box of the picture, in shares of its width and height, and how many metres off a thing must be to be seen through it. */
export type Pane = {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly beyond: number
}

const SHADER = `
struct Pane { box: vec4f, beyond: vec4f }
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var depth: texture_2d<f32>;
@group(0) @binding(2) var<uniform> pane: Pane;

@vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

fn behind(uv: vec2f) -> bool {
  let size = vec2f(textureDimensions(depth));
  return textureLoad(depth, vec2i(uv * size), 0).r > pane.beyond.x;
}

@fragment fn through(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let plain = textureLoad(picture, vec2i(at.xy), 0);
  let uv = at.xy / size;
  if (any(uv < pane.box.xy) || any(uv >= pane.box.zw)) { return plain; }
  let middle = (pane.box.x + pane.box.z) / 2.0;
  let half = (pane.box.z - pane.box.x) / 2.0;
  let u = (uv.x - middle) / half;
  let x = clamp((middle + half * u * (0.8 + 0.5 * pow(abs(u), 6.0))) * size.x - 0.5, 0.0, size.x - 1.0);
  if (!behind(uv) || !behind(vec2f((x + 0.5) / size.x, uv.y))) { return plain; }
  let near = vec2i(i32(x), i32(at.y));
  let next = vec2i(min(near.x + 1, i32(size.x) - 1), near.y);
  return mix(textureLoad(picture, near, 0), textureLoad(picture, next, 0), fract(x));
}
`

const UNIFORM = 0x40 | 0x08 // GPUBufferUsage.UNIFORM | COPY_DST, which a test has no global for

export function createGlass(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({ code: SHADER })
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'corner' },
    fragment: { module, entryPoint: 'through', targets: [{ format }] },
  })
  const values = device.createBuffer({ size: 32, usage: UNIFORM })
  // Made again only when the pictures are, as on a window resize: this draws every frame.
  let bound: { from: GPUTexture; depth: GPUTexture; group: GPUBindGroup } | null = null
  const bind = (from: GPUTexture, depth: GPUTexture) => {
    if (bound?.from !== from || bound.depth !== depth)
      bound = {
        from,
        depth,
        group: device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: from.createView() },
            { binding: 1, resource: depth.createView() },
            { binding: 2, resource: { buffer: values } },
          ],
        }),
      }
    return bound.group
  }
  return {
    /** Draws `from` onto `to` as seen through `pane`. */
    draw: (encoder: GPUCommandEncoder, from: GPUTexture, depth: GPUTexture, to: GPUTexture, pane: Pane) => {
      const { left, top, right, bottom, beyond } = pane
      device.queue.writeBuffer(values, 0, new Float32Array([left, top, right, bottom, beyond, 0, 0, 0]))
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: to.createView(), loadOp: 'clear', storeOp: 'store' }] })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bind(from, depth))
      pass.draw(3)
      pass.end()
    },
  }
}
