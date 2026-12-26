import { Camera2D, SpriteRenderer, SpriteAtlasAsset } from '@ignifx/2d'
import { type App, type AssetHandle, type Entity, f32, i32, Script, type ScriptCallbacks, Vec2 } from '@ignifx/core'
import { particleAssetFromDefinition, particleDefinition, type ParticleAsset } from '@ignifx/particles'
import { ParticleSystem2D } from '@ignifx/particles-2d'
import { BoxCollider2D, CircleCollider2D, type Collision2D, Rigidbody2D } from '@ignifx/physics-2d'
import type { EtchService } from 'strata-react/game'
import { isDarkTheme, type RgbaColor, SHAPES_ATLAS_ADDRESS, shapeScale, stageClearColor } from '../shapes-atlas'
import { MODES, type ModeDef, type ModeId } from './modes'
import { PACKS, type PackDef, type PackId, type TierDef } from './packs'

export const BOING_SORTING_LAYERS = ['Background', 'Arena', 'Guides', 'Pieces', 'FX'] as const
export const BOX_HALF_WIDTH = 3.2
export const CAMERA_ORTHOGRAPHIC_SIZE = 4.5
export const FLOOR_Y = -3.4
export const DROP_Y = 3.1
export const OVERFLOW_Y = 2.0
export const WALL_THICKNESS = 0.5
const SETTLE_AGE_S = 1.2
const DROP_COOLDOWN_S = 0.28
const OVERFLOW_DASH_COUNT = 11
const AIM_DOT_COUNT = 12
const BOX_TOP_Y = OVERFLOW_Y + 0.55

export type BoingBoxEvent =
  | {
      readonly kind: 'merge'
      readonly id: number
      readonly fromName: string
      readonly toName: string
      readonly toId: string
      readonly points: number
    }
  | { readonly kind: 'top-merge'; readonly id: number; readonly name: string; readonly toId: string; readonly points: number }
  | { readonly kind: 'rescue'; readonly id: number }

export type BoingBoxSnapshot = {
  readonly mode: ModeId
  readonly pack: PackId
  readonly score: number
  readonly bestScore: number
  readonly highestTier: number
  readonly currentTier: number
  readonly nextTier: number
  readonly aimX: number
  readonly pieceCount: number
  readonly merges: number
  readonly rescues: number
  readonly overflowProgress: number
  readonly gameOver: boolean
  readonly lastEvent: BoingBoxEvent | null
}

export type BoingBoxOptions = {
  readonly mode: ModeId
  readonly pack: PackId
  readonly packOverride?: PackDef
  readonly dark?: boolean
  readonly random?: () => number
  readonly onChange?: (snapshot: BoingBoxSnapshot) => void
  readonly onGameOver?: (snapshot: BoingBoxSnapshot) => void
}

type PendingMerge = {
  readonly a: Entity
  readonly b: Entity
  readonly tier: number
}

type ArenaPalette = {
  readonly backdrop: RgbaColor
  readonly interior: RgbaColor
  readonly wood: RgbaColor
  readonly dashIdle: RgbaColor
  readonly dashWarn: RgbaColor
  readonly dot: RgbaColor
  readonly halo: RgbaColor
}

function arenaPalette(dark: boolean): ArenaPalette {
  if (dark) {
    return {
      backdrop: stageClearColor(true),
      interior: { r: 0.19, g: 0.23, b: 0.31, a: 1 },
      wood: { r: 0.56, g: 0.4, b: 0.27, a: 1 },
      dashIdle: { r: 0.85, g: 0.68, b: 0.42, a: 0.55 },
      dashWarn: { r: 0.96, g: 0.42, b: 0.36, a: 0.95 },
      dot: { r: 0.72, g: 0.8, b: 0.92, a: 0.5 },
      halo: { r: 0.99, g: 0.82, b: 0.36, a: 0.65 },
    }
  }
  return {
    backdrop: stageClearColor(false),
    interior: { r: 1, g: 0.99, b: 0.96, a: 1 },
    wood: { r: 0.77, g: 0.55, b: 0.35, a: 1 },
    dashIdle: { r: 0.78, g: 0.52, b: 0.25, a: 0.5 },
    dashWarn: { r: 0.86, g: 0.28, b: 0.22, a: 0.92 },
    dot: { r: 0.42, g: 0.36, b: 0.29, a: 0.38 },
    halo: { r: 0.98, g: 0.76, b: 0.22, a: 0.72 },
  }
}

export function tierSpriteSize(tier: TierDef): number {
  return tier.radius >= 0.75 ? 512 : 256
}

function tierSpriteScale(tier: TierDef): number {
  return (tier.radius * 2 * 128) / tierSpriteSize(tier)
}

const controllers = new WeakMap<App, BoingBoxController>()

function getEtch(app: App): EtchService | null {
  const candidate = (app as Partial<{ etch: EtchService }>).etch
  return candidate && typeof candidate.loadSprite === 'function' ? candidate : null
}

/** One dropped bare sprite piece with a Rapier circle collider. */
export class DropPiece extends Script.define({ tier: i32(0), radius: f32(0.34), age: f32(0) }) implements ScriptCallbacks {
  static typeId = 'boing-box/DropPiece'

  merging = false

  update(dt: number): void {
    this.age += dt
  }

  onCollisionEnter(event: Collision2D): void {
    if (this.merging) return
    const otherEntity = event.other
    if (!otherEntity) return
    const other = otherEntity.getComponent(DropPiece)
    if (!other || other.merging || other.tier !== this.tier) return
    this.merging = true
    other.merging = true
    controllers.get(this.app)?.queueMerge(this.entity, otherEntity, this.tier)
  }
}

/** Frame driver running inside ignifx so headless `app.step(dt)` and real WebGPU share one loop. */
export class BoingBoxLoop extends Script implements ScriptCallbacks {
  static typeId = 'boing-box/Loop'

  update(dt: number): void {
    controllers.get(this.app)?.tick(dt)
  }
}

export class BoingBoxController {
  readonly app: App
  readonly mode: ModeDef
  readonly pack: PackDef
  readonly maxTierCount: number
  readonly ready: Promise<void>
  readonly #random: () => number
  readonly #onChange?: (snapshot: BoingBoxSnapshot) => void
  readonly #onGameOver?: (snapshot: BoingBoxSnapshot) => void
  readonly #spriteHandles = new Map<string, AssetHandle<SpriteAtlasAsset>>()
  readonly #shapesAtlas: AssetHandle<SpriteAtlasAsset>
  readonly #sparkleAsset: AssetHandle<ParticleAsset> | null
  readonly #pieces = new Set<Entity>()
  readonly #glowRings = new Map<Entity, Entity>()
  readonly #overflowDashes: SpriteRenderer[] = []
  readonly #aimDots: Entity[] = []
  readonly #mergeQueue: PendingMerge[] = []
  #backdropSprite!: SpriteRenderer
  #interiorSprite!: SpriteRenderer
  #wallSprites: SpriteRenderer[] = []
  #aimHalo!: Entity
  #confetti!: ParticleSystem2D
  #aimMarker!: Entity
  #dark: boolean
  #score = 0
  #bestScore = 0
  #highestTier = 0
  #currentTier = 0
  #nextTier = 0
  #aimX = 0
  #merges = 0
  #rescues = 0
  #cooldown = 0
  #overflowTimer = 0
  #elapsedS = 0
  #eventSeq = 0
  #lastEvent: BoingBoxEvent | null = null
  #gameOver = false
  #disposed = false
  #bestLoaded = false
  #pendingBestSave = false
  #savingBest = false

  constructor(app: App, options: BoingBoxOptions) {
    this.app = app
    this.mode = MODES[options.mode]
    this.pack = options.packOverride ?? PACKS[options.pack]
    this.maxTierCount = Math.min(this.mode.maxTiers, this.pack.tiers.length)
    this.#dark = options.dark ?? isDarkTheme()
    this.#random = options.random ?? Math.random
    this.#onChange = options.onChange
    this.#onGameOver = options.onGameOver
    this.#pickInitialPair()
    this.#shapesAtlas = app.assets.load<SpriteAtlasAsset>(SHAPES_ATLAS_ADDRESS, { type: SpriteAtlasAsset.assetType })
    this.ready = this.#shapesAtlas.promise.then(
      () => undefined,
      () => undefined,
    )
    this.#sparkleAsset = particleAssetFromDefinition(app, particleDefinition('sparkle'), 'memory:boing-box-sparkle.particles.json')
    controllers.set(app, this)
    app.registerComponents([DropPiece, BoingBoxLoop])
    this.#buildArena()
    this.#preloadSprites()
    void this.#loadBestScore()
    this.#applyPalette()
    this.#syncAimMarker()
    this.#emit()
  }

  get elapsedSeconds(): number {
    return Math.round(this.#elapsedS)
  }

  getSnapshot(): BoingBoxSnapshot {
    const overflowProgress = this.mode.overflowSeconds > 0 ? Math.min(1, this.#overflowTimer / this.mode.overflowSeconds) : 0
    return {
      mode: this.mode.id,
      pack: this.pack.id,
      score: this.#score,
      bestScore: this.#bestScore,
      highestTier: this.#highestTier,
      currentTier: this.#currentTier,
      nextTier: this.#nextTier,
      aimX: this.#aimX,
      pieceCount: this.#pieces.size,
      merges: this.#merges,
      rescues: this.#rescues,
      overflowProgress,
      gameOver: this.#gameOver,
      lastEvent: this.#lastEvent,
    }
  }

  setDarkTheme(dark: boolean): void {
    if (this.#disposed || this.#dark === dark) return
    this.#dark = dark
    this.#applyPalette()
  }

  queueMerge(a: Entity, b: Entity, tier: number): void {
    if (this.#gameOver) return
    this.#mergeQueue.push({ a, b, tier })
  }

  pointerToWorldX(xPx: number, widthPx: number, heightPx: number): number {
    // Match `Camera2D`'s half-height projection (`orthographicSize`) across any viewport aspect ratio.
    const halfWidth = CAMERA_ORTHOGRAPHIC_SIZE * (widthPx / Math.max(1, heightPx))
    const share = xPx / Math.max(1, widthPx)
    return (share - 0.5) * halfWidth * 2
  }

  aimAt(worldX: number): void {
    const tier = this.pack.tiers[this.#currentTier]!
    const limit = BOX_HALF_WIDTH - tier.radius - 0.08
    this.#aimX = Math.max(-limit, Math.min(limit, worldX))
    this.#syncAimMarker()
    this.#emit()
  }

  nudgeAim(deltaWorldX: number): void {
    this.aimAt(this.#aimX + deltaWorldX)
  }

  setChosenTier(tierIndex: number): void {
    if (!this.mode.freePick) return
    this.#currentTier = Math.max(0, Math.min(this.maxTierCount - 1, tierIndex))
    this.aimAt(this.#aimX)
  }

  drop(overrideTier?: number): Entity | null {
    if (this.#disposed || this.#gameOver || this.#cooldown > 0) return null
    const tierIndex = overrideTier !== undefined ? Math.max(0, Math.min(this.maxTierCount - 1, overrideTier)) : this.#currentTier
    const entity = this.spawnPiece(tierIndex, this.#aimX, DROP_Y)
    this.#cooldown = DROP_COOLDOWN_S
    const tier = this.pack.tiers[tierIndex]!
    this.#playSound(tier, 'drop', 0.55)
    if (!this.mode.freePick) {
      this.#currentTier = this.#nextTier
      this.#nextTier = this.#pickDropTier()
    }
    this.#syncAimMarker()
    this.#emit()
    return entity
  }

  spawnPiece(tierIndex: number, x: number, y: number): Entity {
    const tier = this.pack.tiers[tierIndex]!
    const scale = tierSpriteScale(tier)
    const entity = this.app.world.createEntity(`piece-${tier.id}`)
    entity.transform.position2D = new Vec2(x, y)
    entity.transform.localScale2D = new Vec2(scale, scale)
    entity.addComponent(Rigidbody2D, {
      bodyType: 'dynamic',
      mass: Math.max(0.4, tier.radius * tier.radius * 3.5),
      linearDamping: 0.25,
      angularDamping: 0.6,
      collisionEvents: 'on',
    })
    entity.addComponent(CircleCollider2D, {
      // `CircleCollider2D` multiplies `radius` by `localScale2D`, so keep physical radius constant at `0.88 * tier.radius`.
      radius: (0.88 * tier.radius) / scale,
      inlineMaterial: { friction: this.mode.friction, restitution: this.mode.restitution },
    })
    const sprite = entity.addComponent(SpriteRenderer)
    const handle = this.#spriteHandles.get(tier.id)
    if (handle) sprite.sprite = handle
    sprite.sortingLayer = 'Pieces'
    sprite.orderInLayer = tierIndex
    entity.addComponent(DropPiece, { tier: tierIndex, radius: tier.radius, age: 0 })
    this.#pieces.add(entity)
    if (tierIndex > this.#highestTier) this.#highestTier = tierIndex
    return entity
  }

  tapAt(screenX: number, screenY: number): boolean {
    const hit = this.app.twoD.pickAt(screenX, screenY)
    if (!hit) return false
    const piece = hit.entity.getComponent(DropPiece)
    if (!piece) return false
    const tier = this.pack.tiers[piece.tier]!
    this.#wiggle(hit.entity, tierSpriteScale(tier))
    this.#playSound(tier, tier.action, 0.85)
    return true
  }

  shakeBox(): void {
    if (this.#disposed) return
    for (const entity of this.#pieces) {
      if (entity.isDestroyed) continue
      const body = entity.getComponent(Rigidbody2D)!
      const impulseX = (this.#random() - 0.5) * 2.4
      const impulseY = 2.6 + this.#random() * 1.4
      body.addImpulse({ x: impulseX, y: impulseY })
    }
    const first = this.pack.tiers[0]!
    this.#playSound(first, 'bounce', 0.7)
  }

  reset(): void {
    for (const entity of this.#pieces) {
      this.#removeGlowRing(entity)
      if (!entity.isDestroyed) entity.destroy()
    }
    this.#pieces.clear()
    this.#mergeQueue.length = 0
    this.#score = 0
    this.#highestTier = 0
    this.#merges = 0
    this.#rescues = 0
    this.#cooldown = 0
    this.#overflowTimer = 0
    this.#elapsedS = 0
    this.#lastEvent = null
    this.#gameOver = false
    this.#pickInitialPair()
    this.#aimX = 0
    this.#applyPalette()
    this.#syncAimMarker()
    this.#emit()
  }

  tick(dt: number): void {
    if (this.#disposed) return
    if (!this.#gameOver) this.#elapsedS += dt
    if (this.#cooldown > 0) this.#cooldown = Math.max(0, this.#cooldown - dt)
    this.#processMerges()
    this.#updatePairGlow()
    this.#checkOverflow(dt)
  }

  dispose(): void {
    this.#disposed = true
    for (const ring of this.#glowRings.values()) {
      if (!ring.isDestroyed) ring.destroy()
    }
    this.#glowRings.clear()
    for (const handle of this.#spriteHandles.values()) {
      handle.release()
    }
    this.#spriteHandles.clear()
    this.#shapesAtlas.release()
    this.#sparkleAsset?.release()
    controllers.delete(this.app)
  }

  #pickInitialPair(): void {
    // Guarantee the first two drops match in guided modes so merging is immediately discoverable.
    if (this.mode.freePick) {
      this.#currentTier = this.#pickDropTier()
      this.#nextTier = this.#pickDropTier()
    } else {
      this.#currentTier = 0
      this.#nextTier = 0
    }
  }

  #spawnShape(
    name: string,
    frameName: 'solid' | 'rounded' | 'ring' | 'dot' | 'dash',
    sortingLayer: (typeof BOING_SORTING_LAYERS)[number],
    orderInLayer: number,
    x: number,
    y: number,
    widthM: number,
    heightM: number,
  ): { entity: Entity; sprite: SpriteRenderer } {
    const entity = this.app.world.createEntity(name)
    const sc = shapeScale(widthM, heightM)
    entity.transform.position2D = new Vec2(x, y)
    entity.transform.localScale2D = new Vec2(sc.x, sc.y)
    const sprite = entity.addComponent(SpriteRenderer)
    sprite.sprite = this.#shapesAtlas
    sprite.frameName = frameName
    sprite.sortingLayer = sortingLayer
    sprite.orderInLayer = orderInLayer
    sprite.pickable = false
    return { entity, sprite }
  }

  #buildArena(): void {
    const camEntity = this.app.world.createEntity('Main Camera')
    const cam = camEntity.addComponent(Camera2D)
    cam.orthographicSize = CAMERA_ORTHOGRAPHIC_SIZE

    // Backdrop + visible toybox stay on separate visual entities so colliders remain unscaled.
    this.#backdropSprite = this.#spawnShape('Backdrop', 'solid', 'Background', 0, 0, 0, 28, 16).sprite
    const interiorH = BOX_TOP_Y - FLOOR_Y
    this.#interiorSprite = this.#spawnShape(
      'Box Interior',
      'rounded',
      'Arena',
      0,
      0,
      FLOOR_Y + interiorH / 2,
      BOX_HALF_WIDTH * 2,
      interiorH,
    ).sprite

    const floorY = FLOOR_Y - WALL_THICKNESS / 2
    const floorW = BOX_HALF_WIDTH * 2 + WALL_THICKNESS * 2
    const floor = this.app.world.createEntity('Floor')
    floor.transform.position2D = new Vec2(0, floorY)
    floor.addComponent(BoxCollider2D, {
      size: { x: floorW, y: WALL_THICKNESS },
      inlineMaterial: { friction: this.mode.friction, restitution: this.mode.restitution },
    })

    const leftX = -BOX_HALF_WIDTH - WALL_THICKNESS / 2
    const leftWall = this.app.world.createEntity('Left Wall')
    leftWall.transform.position2D = new Vec2(leftX, 0.2)
    leftWall.addComponent(BoxCollider2D, {
      size: { x: WALL_THICKNESS, y: 8.6 },
      inlineMaterial: { friction: 0.2, restitution: this.mode.restitution },
    })

    const rightX = BOX_HALF_WIDTH + WALL_THICKNESS / 2
    const rightWall = this.app.world.createEntity('Right Wall')
    rightWall.transform.position2D = new Vec2(rightX, 0.2)
    rightWall.addComponent(BoxCollider2D, {
      size: { x: WALL_THICKNESS, y: 8.6 },
      inlineMaterial: { friction: 0.2, restitution: this.mode.restitution },
    })

    const wallVisH = BOX_TOP_Y - FLOOR_Y + WALL_THICKNESS
    const wallVisY = FLOOR_Y - WALL_THICKNESS / 2 + wallVisH / 2 - WALL_THICKNESS / 2
    this.#wallSprites = [
      this.#spawnShape('Floor Visual', 'rounded', 'Arena', 2, 0, floorY, floorW, WALL_THICKNESS).sprite,
      this.#spawnShape('Left Wall Visual', 'rounded', 'Arena', 2, leftX, wallVisY, WALL_THICKNESS, wallVisH).sprite,
      this.#spawnShape('Right Wall Visual', 'rounded', 'Arena', 2, rightX, wallVisY, WALL_THICKNESS, wallVisH).sprite,
    ]

    for (let i = 0; i < OVERFLOW_DASH_COUNT; i += 1) {
      const share = i / (OVERFLOW_DASH_COUNT - 1)
      const x = -BOX_HALF_WIDTH + 0.35 + share * (BOX_HALF_WIDTH * 2 - 0.7)
      this.#overflowDashes.push(this.#spawnShape(`Overflow Dash ${i}`, 'dash', 'Guides', 1, x, OVERFLOW_Y, 0.36, 0.08).sprite)
    }

    for (let i = 0; i < AIM_DOT_COUNT; i += 1) {
      const share = i / (AIM_DOT_COUNT - 1)
      const y = DROP_Y - 0.55 - share * (DROP_Y - 0.55 - (FLOOR_Y + 0.35))
      this.#aimDots.push(this.#spawnShape(`Aim Dot ${i}`, 'dot', 'Guides', 0, 0, y, 0.09, 0.09).entity)
    }

    this.#aimHalo = this.#spawnShape('Aim Halo', 'ring', 'Guides', 2, 0, DROP_Y, 0.8, 0.8).entity

    const marker = this.app.world.createEntity('Aim Preview')
    marker.addComponent(SpriteRenderer).sortingLayer = 'Pieces'
    this.#aimMarker = marker

    const fx = this.app.world.createEntity('Confetti')
    this.#confetti = fx.addComponent(ParticleSystem2D, {
      definition: this.#sparkleAsset,
      atlas: this.#shapesAtlas,
      playOnAwake: false,
      sortingLayer: 'FX',
    })

    const driver = this.app.world.createEntity('BoingBox Loop')
    driver.addComponent(BoingBoxLoop)
  }

  #applyPalette(): void {
    const pal = arenaPalette(this.#dark)
    this.#backdropSprite.color = pal.backdrop
    this.#interiorSprite.color = pal.interior
    for (const wall of this.#wallSprites) {
      wall.color = pal.wood
    }
    this.#tintOverflowDashes()
    for (const dot of this.#aimDots) {
      dot.getComponent(SpriteRenderer)!.color = pal.dot
    }
    this.#aimHalo.getComponent(SpriteRenderer)!.color = pal.halo
  }

  #tintOverflowDashes(): void {
    const pal = arenaPalette(this.#dark)
    const warn = this.mode.overflowSeconds > 0 ? Math.min(1, this.#overflowTimer / this.mode.overflowSeconds) : 0
    const color =
      warn > 0
        ? {
            r: pal.dashIdle.r + (pal.dashWarn.r - pal.dashIdle.r) * warn,
            g: pal.dashIdle.g + (pal.dashWarn.g - pal.dashIdle.g) * warn,
            b: pal.dashIdle.b + (pal.dashWarn.b - pal.dashIdle.b) * warn,
            a: pal.dashIdle.a + (pal.dashWarn.a - pal.dashIdle.a) * warn,
          }
        : pal.dashIdle
    for (const dash of this.#overflowDashes) {
      dash.color = color
    }
  }

  #preloadSprites(): void {
    const etch = getEtch(this.app)
    if (!etch) return
    for (const tier of this.pack.tiers.slice(0, this.maxTierCount)) {
      this.#spriteHandles.set(tier.id, etch.loadSprite(tier.id, { size: tierSpriteSize(tier) }))
    }
  }

  #syncAimMarker(): void {
    const show = !this.#gameOver && this.mode.aimGuide
    const marker = this.#aimMarker
    marker.active = show
    const tier = this.pack.tiers[this.#currentTier]!
    const sc = tierSpriteScale(tier)
    marker.transform.position2D = new Vec2(this.#aimX, DROP_Y)
    marker.transform.localScale2D = new Vec2(sc, sc)
    const sprite = marker.getComponent(SpriteRenderer)!
    const handle = this.#spriteHandles.get(tier.id)
    if (handle) sprite.sprite = handle
    sprite.color = { r: 1, g: 1, b: 1, a: 0.9 }
    sprite.pickable = false

    const haloSc = shapeScale(tier.radius * 2.25, tier.radius * 2.25)
    this.#aimHalo.active = show
    this.#aimHalo.transform.position2D = new Vec2(this.#aimX, DROP_Y)
    this.#aimHalo.transform.localScale2D = new Vec2(haloSc.x, haloSc.y)

    for (const dot of this.#aimDots) {
      dot.active = show
      dot.transform.position2D = new Vec2(this.#aimX, dot.transform.position2D.y)
    }
  }

  #removeGlowRing(piece: Entity): void {
    const ring = this.#glowRings.get(piece)
    if (ring) {
      this.#glowRings.delete(piece)
      if (!ring.isDestroyed) ring.destroy()
    }
  }

  #processMerges(): void {
    if (this.#gameOver) {
      this.#mergeQueue.length = 0
      return
    }
    if (this.#mergeQueue.length === 0) return
    const batch = this.#mergeQueue.splice(0, this.#mergeQueue.length)
    let changed = false
    for (const merge of batch) {
      if (merge.a.isDestroyed || merge.b.isDestroyed) continue
      const posA = merge.a.transform.position2D
      const posB = merge.b.transform.position2D
      const midX = (posA.x + posB.x) / 2
      const midY = (posA.y + posB.y) / 2
      this.#removeGlowRing(merge.a)
      this.#removeGlowRing(merge.b)
      this.#pieces.delete(merge.a)
      this.#pieces.delete(merge.b)
      merge.a.destroy()
      merge.b.destroy()
      this.#merges += 1
      changed = true

      const fromTier = this.pack.tiers[merge.tier]!
      const nextIndex = merge.tier + 1
      if (nextIndex < this.maxTierCount) {
        const nextTier = this.pack.tiers[nextIndex]!
        const spawned = this.spawnPiece(nextIndex, midX, midY)
        this.#wiggle(spawned, tierSpriteScale(nextTier))
        this.#score += nextTier.score
        this.#eventSeq += 1
        this.#lastEvent = {
          kind: 'merge',
          id: this.#eventSeq,
          fromName: fromTier.name,
          toName: nextTier.name,
          toId: nextTier.id,
          points: nextTier.score,
        }
        this.#burst(midX, midY, 18)
        this.#playSound(nextTier, nextTier.action, 0.9)
      } else {
        const points = fromTier.score * 2
        this.#score += points
        this.#eventSeq += 1
        this.#lastEvent = {
          kind: 'top-merge',
          id: this.#eventSeq,
          name: fromTier.name,
          toId: fromTier.id,
          points,
        }
        this.#burst(midX, midY, 30)
        this.#playSound(fromTier, fromTier.action, 1.0)
      }
      if (this.#score > this.#bestScore) {
        this.#bestScore = this.#score
        void this.#saveBestScore()
      }
    }
    if (changed) this.#emit()
  }

  #checkOverflow(dt: number): void {
    if (this.#gameOver || this.mode.overflowMode === 'none') return
    let overflowing = false
    for (const entity of this.#pieces) {
      if (entity.isDestroyed) {
        this.#removeGlowRing(entity)
        this.#pieces.delete(entity)
        continue
      }
      const piece = entity.getComponent(DropPiece)
      if (!piece || piece.age < SETTLE_AGE_S) continue
      if (entity.transform.position2D.y + piece.radius > OVERFLOW_Y) {
        overflowing = true
        break
      }
    }
    if (!overflowing) {
      if (this.#overflowTimer !== 0) {
        this.#overflowTimer = 0
        this.#tintOverflowDashes()
        this.#emit()
      }
      return
    }
    this.#overflowTimer += dt
    this.#tintOverflowDashes()
    if (this.#overflowTimer < this.mode.overflowSeconds) {
      this.#emit()
      return
    }
    this.#overflowTimer = 0
    this.#tintOverflowDashes()
    if (this.mode.overflowMode === 'rescue') {
      this.#runBubbleRescue()
    } else {
      this.#gameOver = true
      this.#syncAimMarker()
      const snap = this.getSnapshot()
      this.#emit()
      this.#onGameOver?.(snap)
    }
  }

  #runBubbleRescue(): void {
    const candidates = [...this.#pieces]
      .filter(e => !e.isDestroyed)
      .sort((a, b) => b.transform.position2D.y - a.transform.position2D.y)
      .slice(0, 2)
    for (const entity of candidates) {
      const pos = entity.transform.position2D
      this.#burst(pos.x, pos.y, 14)
      this.#removeGlowRing(entity)
      this.#pieces.delete(entity)
      entity.destroy()
    }
    this.#rescues += 1
    this.#eventSeq += 1
    this.#lastEvent = { kind: 'rescue', id: this.#eventSeq }
    this.#playSound(this.pack.tiers[0]!, 'pop', 0.7)
    this.#emit()
  }

  #updatePairGlow(): void {
    const pal = arenaPalette(this.#dark)
    const pulse = 1 + 0.06 * Math.sin(this.#elapsedS * 5)
    for (const entity of this.#pieces) {
      if (entity.isDestroyed) {
        this.#removeGlowRing(entity)
        continue
      }
      const piece = entity.getComponent(DropPiece)!
      const tier = this.pack.tiers[piece.tier]!
      if (this.mode.pairGlow && !this.#gameOver && piece.tier === this.#currentTier) {
        let ring = this.#glowRings.get(entity)
        if (!ring) {
          ring = this.#spawnShape(`Glow-${tier.id}`, 'ring', 'Guides', 3, 0, 0, 1, 1).entity
          this.#glowRings.set(entity, ring)
        }
        const sc = shapeScale(tier.radius * 2.35 * pulse, tier.radius * 2.35 * pulse)
        ring.transform.position2D = new Vec2(entity.transform.position2D.x, entity.transform.position2D.y)
        ring.transform.localScale2D = new Vec2(sc.x, sc.y)
        ring.getComponent(SpriteRenderer)!.color = pal.halo
      } else {
        this.#removeGlowRing(entity)
      }
    }
  }

  #wiggle(entity: Entity, baseScale: number): void {
    this.app.tweens.to(
      entity.transform,
      { localScale: { x: baseScale * 1.18, y: baseScale * 0.84, z: 1 } },
      { duration: 0.09, yoyo: true, loop: 1, ease: 'quadOut' },
    )
  }

  #burst(x: number, y: number, count: number): void {
    this.#confetti.entity.transform.position2D = new Vec2(x, y)
    this.#confetti.emit(count)
  }

  #playSound(tier: TierDef, action: string, volume: number): void {
    const etch = getEtch(this.app)
    if (!etch) return
    void etch.playSound(tier.id, action, { fallback: tier.fallback, volume })
  }

  #pickDropTier(): number {
    const upper = Math.min(this.mode.maxDropTier, this.maxTierCount - 1)
    return Math.floor(this.#random() * (upper + 1))
  }

  #storageKey(): string {
    return `best-${this.mode.id}-${this.pack.id}`
  }

  async #loadBestScore(): Promise<void> {
    try {
      const stored = await this.app.storage.namespace('boing-box').get<number>(this.#storageKey())
      if (this.#disposed) return
      const storedBest = typeof stored === 'number' ? stored : 0
      const shouldFlush = this.#pendingBestSave
      this.#pendingBestSave = false
      this.#bestLoaded = true
      if (storedBest > this.#bestScore) {
        this.#bestScore = storedBest
        this.#emit()
      } else if (shouldFlush && this.#bestScore > storedBest) {
        void this.#saveBestScore()
      }
    } catch {
      // Best-score persistence is non-fatal when offline or unconfigured.
    }
  }

  async #saveBestScore(): Promise<void> {
    if (!this.#bestLoaded || this.#savingBest) {
      this.#pendingBestSave = true
      return
    }
    this.#savingBest = true
    try {
      do {
        this.#pendingBestSave = false
        await this.app.storage.namespace('boing-box').set(this.#storageKey(), this.#bestScore)
      } while (this.#pendingBestSave)
    } catch {
      // Best-score persistence is non-fatal when offline or unconfigured.
    } finally {
      this.#savingBest = false
    }
  }

  #emit(): void {
    this.#onChange?.(this.getSnapshot())
  }
}

export function createBoingBoxGame(app: App, options: BoingBoxOptions): BoingBoxController {
  return new BoingBoxController(app, options)
}
