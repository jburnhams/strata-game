import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'
import { alwaysRegisterSkinning, liteSkinning } from '../../vite-lite-skinning'

const FILE = 'node_modules/@babylonjs/lite/lib/material/pbr/pbr-renderable.js'

describe('the Babylon Lite skinning fix', () => {
  it('still applies to the installed library', () => {
    const out = liteSkinning.transform(readFileSync(FILE, 'utf8'), `/app/${FILE}`)
    expect(out?.code).toContain('[true, () => import("./fragments/skeleton-fragment.js")]')
    expect(out?.code).toContain('[true, () => import("./fragments/morph-fragment.js")]')
  })

  it('leaves other files alone and fails loudly when the code moves', () => {
    expect(liteSkinning.transform('[hasSomeSkeletons,', '/app/src/main.tsx')).toBeNull()
    expect(() => alwaysRegisterSkinning('nothing here')).toThrow('hasSomeSkeletons')
  })
})
