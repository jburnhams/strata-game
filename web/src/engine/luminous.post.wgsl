// @ignifx post
// @ignifx uniform sunX: f32 = 0.5 range(-4, 5)
// @ignifx uniform sunY: f32 = -1 range(-4, 5)
// @ignifx uniform sunSeen: f32 = 0 range(0, 1)
// @ignifx uniform warmth: f32 = 0 range(0, 1)
// @ignifx uniform night: f32 = 0 range(0, 1)

// Luminous: the town as a painter of light would show it (Turn the Day, where the light is what changes). Shading stays
// smooth, so a sky can run from gold to violet without steps. Light spills: a soft halo round the sun and rays of it through
// whatever is bright, warmer the lower the sun. Shadows go cool and never black, midday stays fresh blue while sunsets go
// peach-gold, and the whole is laid on a faint canvas weave with the corners a little darker, as in a framed painting.

const GREY = vec3<f32>(0.2126, 0.7152, 0.0722);

fn at(uv: vec2<f32>) -> vec3<f32> {
  return textureSampleLevel(inputTexture, inputTextureSampler, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
}

fn specki(p: vec2<i32>) -> f32 {
  let k = bitcast<vec2<u32>>(p);
  var h = k.x * 374761393u + k.y * 668265263u + 1013904223u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
}

fn cloud(p: vec2<f32>) -> f32 {
  let i = vec2<i32>(floor(p));
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(specki(i), specki(i + vec2<i32>(1, 0)), u.x),
    mix(specki(i + vec2<i32>(0, 1)), specki(i + vec2<i32>(1, 1)), u.x),
    u.y,
  );
}

fn mainFragment(in: PostInput) -> vec4<f32> {
  let size = shaderUniforms.screenSize;
  let pixel = 1.0 / size;
  let scale = max(size.y / 900.0, 0.5);
  let aspect = size.x / size.y;
  let warmth = shaderUniforms.warmth;
  let night = shaderUniforms.night;

  // A soft brush: a ring of eight round each point, taken in only where the picture is calm, so edges stay crisp.
  let centre = at(in.uv);
  var ring = vec3<f32>(0.0);
  for (var i = 0; i < 8; i++) {
    let a = f32(i) * 0.785398 + 0.39;
    ring += at(in.uv + vec2<f32>(cos(a), sin(a)) * 1.8 * scale * pixel);
  }
  ring /= 8.0;
  let edge = abs(dot(ring - centre, GREY));
  var colour = mix(centre, ring, 0.55 * (1.0 - smoothstep(0.02, 0.09, edge)));

  // Light from the sun: a halo, and rays through whatever bright is between it and here.
  let sun = vec2<f32>(shaderUniforms.sunX, shaderUniforms.sunY);
  let seen = shaderUniforms.sunSeen * (1.0 - night * 0.6);
  if (seen > 0.001) {
    let to = sun - in.uv;
    let far = length(to * vec2<f32>(aspect, 1.0));
    let tint = mix(vec3<f32>(1.0, 0.96, 0.88), vec3<f32>(1.0, 0.68, 0.40), warmth);
    let halo = exp(-far * mix(3.4, 2.3, warmth)) * 0.34 + exp(-far * 14.0) * 0.28;
    var rays = 0.0;
    var weight = 1.0;
    let step = to / 28.0;
    var p = in.uv + step * specki(vec2<i32>(floor(in.uv * size)));
    for (var i = 0; i < 28; i++) {
      let s = at(p);
      rays += max(dot(s, GREY) - 0.62, 0.0) * weight;
      weight *= 0.95;
      p += step;
    }
    rays = rays / 28.0 * mix(1.8, 3.0, warmth);
    colour += tint * (halo + rays) * seen;
  }

  // A filmic shoulder, so bright sunsets roll off warmly into peach-cream instead of clipping flat yellow.
  colour = colour / (1.0 + colour * 0.24) * 1.18;

  // Cool shadows and sunlit highlights: crisp neutral blue skies at midday, apricot-gold at sunrise/sunset, indigo at night.
  let g = dot(colour, GREY);
  let shade = mix(vec3<f32>(0.30, 0.36, 0.56), vec3<f32>(0.15, 0.19, 0.42), night);
  let lit = mix(vec3<f32>(1.0, 0.995, 0.98), vec3<f32>(1.0, 0.80, 0.56), warmth);
  let toned = colour * mix(shade * 1.6, lit, smoothstep(0.05, 0.72, g));
  colour = mix(colour, toned, 0.36 + warmth * 0.14);
  colour = max(colour, mix(vec3<f32>(0.032, 0.03, 0.06), vec3<f32>(0.028, 0.038, 0.09), night));

  // Richer colour in the middle tones, and more of it at a golden hour.
  let g2 = dot(colour, GREY);
  colour = g2 + (colour - g2) * (1.08 + warmth * 0.16 - night * 0.10);

  // A faint canvas weave under it all.
  let q = in.uv * size / scale;
  let weave = (sin(q.x * 1.9) * sin(q.y * 1.9)) * 0.5 + 0.5;
  let tooth = cloud(q * 0.35) * 0.6 + cloud(q * 1.7) * 0.4;
  colour *= 0.968 + 0.022 * weave + 0.028 * tooth;

  // The corners a little darker and warmer, as round a framed painting.
  let off = (in.uv - 0.5) * vec2<f32>(1.0, 1.15);
  let corner = smoothstep(0.40, 0.95, length(off));
  colour = mix(colour, colour * vec3<f32>(0.82, 0.75, 0.74), corner * (0.50 + night * 0.25));

  return vec4<f32>(clamp(colour, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
