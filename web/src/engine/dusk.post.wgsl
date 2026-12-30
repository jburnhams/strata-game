// @ignifx post
// @ignifx uniform crisp: f32 = 0.35 range(0, 1)
// @ignifx uniform toning: f32 = 0.5 range(0, 1)
// @ignifx uniform dark: f32 = 0.45 range(0, 1)

// Evening under electric light: every dot kept, edges a little sharpened, shade turned blue and lit places amber, and the
// corners of the picture falling away.

const GREY = vec3<f32>(0.2126, 0.7152, 0.0722);

fn at(uv: vec2<f32>) -> vec3<f32> {
  return textureSampleLevel(inputTexture, inputTextureSampler, uv, 0.0).rgb;
}

fn mainFragment(in: PostInput) -> vec4<f32> {
  let pixel = 1.0 / shaderUniforms.screenSize;
  let here = at(in.uv);
  let round = (at(in.uv + vec2<f32>(pixel.x, 0.0)) + at(in.uv - vec2<f32>(pixel.x, 0.0)) + at(in.uv + vec2<f32>(0.0, pixel.y)) + at(in.uv - vec2<f32>(0.0, pixel.y))) / 4.0;
  var colour = clamp(here + (here - round) * shaderUniforms.crisp, vec3<f32>(0.0), vec3<f32>(1.0));
  let g = dot(colour, GREY);
  let tint = mix(vec3<f32>(0.82, 0.94, 1.22), vec3<f32>(1.08, 1.0, 0.88), smoothstep(0.12, 0.6, g));
  colour *= mix(vec3<f32>(1.0), tint, shaderUniforms.toning);
  // A little more between dark and light.
  colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), 0.3);
  let off = (in.uv - 0.5) * vec2<f32>(1.0, 1.1);
  colour *= 1.0 - shaderUniforms.dark * smoothstep(0.3, 0.8, length(off));
  return vec4<f32>(clamp(colour, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
