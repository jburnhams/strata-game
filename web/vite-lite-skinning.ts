// Babylon Lite 1.34 (and 1.48) registers the PBR skeleton and morph shader parts only when the first batch of meshes it
// builds has one. A skinned model added later is composed without them and cached, so once another batch registers them its
// bind group no longer fits its layout: a WebGPU validation error, and a blank picture if a pass records that draw (the
// depth-of-field depth pass does). Registering both from the first batch removes the order dependence. The two parts do
// nothing for a mesh without bones or morphs. Delete this when the library registers them per mesh.
const FILE = /@babylonjs[\\/]lite[\\/]lib[\\/]material[\\/]pbr[\\/]pbr-renderable\.js/

export function alwaysRegisterSkinning(code: string): string {
  return ['[hasSomeSkeletons,', '[hasSomeMorphs,'].reduce((out, flag) => {
    // Loud on an upgrade that moves the code: a silent miss would bring the blank picture back.
    if (!out.includes(flag)) throw new Error(`vite-lite-skinning: "${flag}" is not in Babylon Lite's pbr-renderable.js`)
    return out.replace(flag, '[true,')
  }, code)
}

export const liteSkinning = {
  name: 'strata:lite-skinning',
  transform(code: string, id: string) {
    return FILE.test(id) ? { code: alwaysRegisterSkinning(code), map: null } : null
  },
}
