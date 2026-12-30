import { describe, expect, it } from 'vite-plus/test'
import { COVERS, LIQUIDS, VESSELS } from '../../src/games/potion-shop/assets'
import { sizeOf, stock } from '../../src/games/potion-shop/shop'

const { wares } = stock()
const SHELVES = [1.34, 2.06, 2.78]

describe('what stands on the Potion Shop shelves', () => {
  it('starts clear of the shelf above, the back wall and the front edge', () => {
    const shelved = wares.filter(ware => SHELVES.includes(ware.at[1]))
    expect(shelved.length).toBeGreaterThan(15)
    for (const { shape, at, scale } of shelved) {
      const [, tall, deep] = sizeOf(shape)
      expect(tall * scale).toBeLessThan(0.645) // up to the underside of the shelf above
      expect(at[2] + (deep * scale) / 2).toBeLessThanOrEqual(2.35) // the wall
      expect(at[2] - (deep * scale) / 2).toBeGreaterThanOrEqual(1.99) // the front of the shelf
    }
  })

  it('excludes decorative counter props from interactive wares', () => {
    expect(wares).toHaveLength(22)
    expect(wares.every(ware => ware.shape.startsWith('bottle-') || ware.shape.startsWith('book-'))).toBe(true)
  })

  it('shows every colour and material', () => {
    const colours = new Set(wares.map(ware => ware.colour))
    const materials = new Set(wares.map(ware => ware.material))
    for (const colour of [...LIQUIDS, ...COVERS]) expect(colours).toContain(colour)
    for (const material of VESSELS) expect(materials).toContain(material)
  })
})
