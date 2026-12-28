// @ignifx post
// @ignifx uniform soft: f32 = 14 range(0, 40)
// @ignifx uniform glow: f32 = 0.4 range(0, 1)

// Sugar paste, early on a sunny morning (learning-research games/cube-cakes/icing, the look Jonathan chose): light goes a
// little way in and comes out again, the dark is plum jam and never black, and the light is cream.

fn at(uv: vec2<f32>) -> vec3<f32> {
  return textureSampleLevel(inputTexture, inputTextureSampler, uv, 0.0).rgb;
}

fn mainFragment(in: PostInput) -> vec4<f32> {
  let size = shaderUniforms.screenSize;
  let reach = shaderUniforms.soft * max(size.y / 900.0, 0.5) / size;
  let colour = at(in.uv);
  var wide = vec3<f32>(0.0);
  for (var i = 0; i < 16; i++) {
    let r = sqrt((f32(i) + 0.5) / 16.0);
    let a = f32(i) * 2.39996;
    wide += at(in.uv + vec2<f32>(cos(a), sin(a)) * r * reach);
  }
  var col = mix(colour, max(colour, wide / 16.0), shaderUniforms.glow);
  let l = dot(col, vec3<f32>(0.3, 0.59, 0.11));
  col += (1.0 - smoothstep(0.0, 0.55, l)) * vec3<f32>(0.09, 0.015, 0.05);
  col = mix(col, vec3<f32>(1.0, 0.965, 0.9), 0.22 * smoothstep(0.72, 1.0, l));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
