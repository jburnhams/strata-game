// @ignifx post
// @ignifx uniform brush: f32 = 3 range(0, 6)
// @ignifx uniform toning: f32 = 0.22 range(0, 1)
// @ignifx uniform dark: f32 = 0.35 range(0, 1)

// A hand-painted picture. Each point takes the average of the calmest of the four squares round it (Kuwahara's filter):
// flat dabs of paint with crisp edges, which also keeps numbers and marks easy to read. A square of 16 dots is read as four
// points between them, which the graphics card gives the mean of for nothing: every dot of the picture is read 17 times, not 65.

const GREY = vec3<f32>(0.2126, 0.7152, 0.0722);

fn at(uv: vec2<f32>) -> vec3<f32> {
  return textureSampleLevel(inputTexture, inputTextureSampler, uv, 0.0).rgb;
}

fn speck(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453);
}

fn cloud(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2<f32>(1.0, 0.0)), u.x), mix(speck(i + vec2<f32>(0.0, 1.0)), speck(i + vec2<f32>(1.0, 1.0)), u.x), u.y);
}

fn mainFragment(in: PostInput) -> vec4<f32> {
  let size = shaderUniforms.screenSize;
  let pixel = 1.0 / size;
  let scale = max(size.y / 900.0, 0.5); // a brush as wide in any size of picture
  let gap = max(shaderUniforms.brush * scale / 3.0, 0.4);
  var colour = at(in.uv);
  var calmest = 1e9;
  for (var k = 0; k < 4; k++) {
    let way = vec2<f32>(select(-1.0, 1.0, (k & 1) == 1), select(-1.0, 1.0, k > 1));
    var sum = vec3<f32>(0.0);
    var square = 0.0;
    for (var i = 0; i < 4; i++) {
      let c = at(in.uv + way * (vec2<f32>(f32(i % 2), f32(i / 2)) * 2.0 + 0.5) * gap * pixel);
      let g = dot(c, GREY);
      sum += c;
      square += g * g;
    }
    let mean = sum / 4.0;
    let g = dot(mean, GREY);
    let spread = square / 4.0 - g * g;
    if (spread < calmest) {
      calmest = spread;
      colour = mean;
    }
  }
  // Dry streaks of the brush, still on the canvas, as if it were on the paper under the paint.
  let p = in.uv * size / scale;
  let streaks = cloud(vec2<f32>(p.x * 0.05 + p.y * 0.02, p.y * 0.32 - p.x * 0.05)) * 0.6 + cloud(p * 0.7) * 0.4;
  colour *= 0.93 + 0.14 * streaks;
  // Towards the room's own paints: darks to umber, lights to cream. Blues are left, for the moon.
  let g = dot(colour, GREY);
  let room = select(mix(vec3<f32>(0.56, 0.40, 0.24), vec3<f32>(1.0, 0.90, 0.72), clamp((g - 0.45) / 0.5, 0.0, 1.0)), mix(vec3<f32>(0.09, 0.055, 0.04), vec3<f32>(0.56, 0.40, 0.24), g / 0.45), g < 0.45);
  let warm = 1.0 - clamp((max(colour.b, colour.g) - colour.r) * 3.0, 0.0, 1.0);
  colour = mix(g + (colour - g) * 1.1, room, shaderUniforms.toning * warm);
  let off = (in.uv - 0.5) * vec2<f32>(1.0, 1.1);
  colour *= 1.0 - shaderUniforms.dark * smoothstep(0.35, 0.85, length(off));
  return vec4<f32>(clamp(colour, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
