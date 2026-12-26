import { Camera2D, SpriteRenderer, SpriteAtlasAsset } from '@ignifx/2d'
import { type App, type AssetHandle, type Entity, f32, Script, type ScriptCallbacks, Vec2 } from '@ignifx/core'
import { BoxCollider2D, CircleCollider2D, Rigidbody2D } from '@ignifx/physics-2d'
import type { EtchService } from 'strata-react/game'
import { isDarkTheme, type RgbaColor, SHAPES_ATLAS_ADDRESS, shapeScale, stageClearColor } from '../shapes-atlas'
import { computeBodySpec, type DerivedBodySpec, soundActionFor, type WorldConcept } from '../world'
import { GRAVITIES, type GravityId, type PresetId, type PropKind, type ScaleMode } from './modes'

export const PLAYGROUND_SORTING_LAYERS = ['Background', 'Arena', 'Pieces'] as const
export const CAMERA_ORTHOGRAPHIC_SIZE = 4.6
export const CAMERA_Y = 0.2
export const ARENA_HALF_WIDTH = 5.4
export const FLOOR_Y = -3.4
export const WALL_THICKNESS = 0.5
const MAX_ITEMS = 40
const MAX_FLING_SPEED = 14
const FLOOR_TOLERANCE = 0.16

export type SpatialRelation = {
  readonly subjectId: string
  readonly subject: string
  readonly kind: 'inside' | 'on_top' | 'touching' | 'on_floor'
  readonly objectId: string | null
  readonly object: string
  readonly sentence: string
}

export type SpawnedItemState = {
  readonly id: string
  readonly concept: WorldConcept
  readonly spec: DerivedBodySpec
  readonly x: number
  readonly y: number
}

export type PlaygroundSnapshot = {
  readonly scaleMode: ScaleMode
  readonly gravity: GravityId
  readonly preset: PresetId
  readonly itemCount: number
  readonly propCount: number
  readonly selected: SpawnedItemState | null
  readonly relations: readonly SpatialRelation[]
  readonly selectedRelations: readonly SpatialRelation[]
}

export type PlaygroundOptions = {
  readonly catalog: readonly WorldConcept[]
  readonly scaleMode?: ScaleMode
  readonly gravity?: GravityId
  readonly preset?: PresetId
  readonly dark?: boolean
  readonly onChange?: (snapshot: PlaygroundSnapshot) => void
}

type ItemRecord = {
  readonly id: string
  readonly entity: Entity
  readonly concept: WorldConcept
  spec: DerivedBodySpec
  readonly hasSprite: boolean
}

type BoxPropRecord = {
  readonly id: string
  readonly name: string
  readonly entities: readonly Entity[]
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

type PropRecord =
  | BoxPropRecord
  | {
      readonly id: string
      readonly kind: 'ramp'
      readonly entities: readonly Entity[]
    }
  | {
      readonly id: string
      readonly kind: 'seesaw'
      readonly entities: readonly Entity[]
      readonly plank: Entity
      readonly plankVisual: Entity
      readonly fulcrum: { readonly x: number; readonly y: number }
    }

const controllers = new WeakMap<App, Playground2DController>()

function getEtch(app: App): EtchService | null {
  const candidate = (app as Partial<{ etch: EtchService }>).etch
  return candidate && typeof candidate.loadSprite === 'function' ? candidate : null
}

/** Tag attached to spawned concept entities so `app.twoD.pickAt` resolves directly back to an item id. */
export class PlaygroundItem extends Script.define({ itemIndex: f32(0) }) {
  static typeId = 'playground-2d/Item'
  itemId = ''
}

/** Engine-driven loop keeping seesaws pinned to their fulcrums and updating snapshot state on fixed ticks. */
export class PlaygroundLoop extends Script implements ScriptCallbacks {
  static typeId = 'playground-2d/Loop'

  update(dt: number): void {
    controllers.get(this.app)?.tick(dt)
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function overlaps1D(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) > 0.05
}

function playgroundPalette(dark: boolean): {
  backdrop: RgbaColor
  wood: RgbaColor
  ramp: RgbaColor
  seesaw: RgbaColor
} {
  return dark
    ? {
        backdrop: stageClearColor(true),
        wood: { r: 0.56, g: 0.4, b: 0.27, a: 1 },
        ramp: { r: 0.43, g: 0.55, b: 0.72, a: 1 },
        seesaw: { r: 0.78, g: 0.58, b: 0.32, a: 1 },
      }
    : {
        backdrop: stageClearColor(false),
        wood: { r: 0.75, g: 0.53, b: 0.34, a: 1 },
        ramp: { r: 0.36, g: 0.5, b: 0.67, a: 1 },
        seesaw: { r: 0.84, g: 0.6, b: 0.26, a: 1 },
      }
}

export class Playground2DController {
  readonly app: App
  readonly ready: Promise<void>
  readonly #catalog: Map<string, WorldConcept>
  readonly #onChange?: (snapshot: PlaygroundSnapshot) => void
  readonly #shapesAtlas: AssetHandle<SpriteAtlasAsset>
  readonly #spriteHandles = new Map<string, AssetHandle<SpriteAtlasAsset>>()
  readonly #items = new Map<string, ItemRecord>()
  readonly #props: PropRecord[] = []
  readonly #arenaSprites: SpriteRenderer[] = []
  readonly #propSprites: Array<{ readonly sprite: SpriteRenderer; readonly tone: 'wood' | 'ramp' | 'seesaw' }> = []
  #backdropSprite!: SpriteRenderer
  #dark: boolean
  #scaleMode: ScaleMode
  #gravity: GravityId
  #preset: PresetId
  #nextId = 1
  #selectedId: string | null = null
  #drag: { id: string; lastPos: { x: number; y: number }; vel: { x: number; y: number } } | null = null
  #emitTimer = 0
  #disposed = false

  constructor(app: App, options: PlaygroundOptions) {
    this.app = app
    this.#catalog = new Map(options.catalog.map(c => [c.name.toLowerCase(), c]))
    this.#scaleMode = options.scaleMode ?? 'toybox'
    this.#gravity = options.gravity ?? 'earth'
    this.#preset = options.preset ?? 'desk'
    this.#dark = options.dark ?? isDarkTheme()
    this.#onChange = options.onChange
    this.#shapesAtlas = app.assets.load<SpriteAtlasAsset>(SHAPES_ATLAS_ADDRESS, { type: SpriteAtlasAsset.assetType })
    const ignore = () => undefined
    this.ready = this.#shapesAtlas.promise.then(ignore, ignore)
    controllers.set(app, this)
    app.registerComponents([PlaygroundItem, PlaygroundLoop])
    this.#buildArena()
    this.loadPreset(this.#preset)
  }

  setDarkTheme(dark: boolean): void {
    if (this.#disposed || this.#dark === dark) return
    this.#dark = dark
    const pal = playgroundPalette(dark)
    this.#backdropSprite.color = pal.backdrop
    for (const s of this.#arenaSprites) {
      s.color = pal.wood
    }
    for (const entry of this.#propSprites) {
      if (!entry.sprite.isDestroyed) entry.sprite.color = pal[entry.tone]
    }
  }

  get scaleMode(): ScaleMode {
    return this.#scaleMode
  }

  get gravity(): GravityId {
    return this.#gravity
  }

  get selectedId(): string | null {
    return this.#selectedId
  }

  pointerToWorld(xPx: number, yPx: number, widthPx: number, heightPx: number): { x: number; y: number } {
    const safeW = Math.max(1, widthPx)
    const safeH = Math.max(1, heightPx)
    const halfWidth = CAMERA_ORTHOGRAPHIC_SIZE * (safeW / safeH)
    return {
      x: (xPx / safeW - 0.5) * halfWidth * 2,
      y: CAMERA_Y + (0.5 - yPx / safeH) * CAMERA_ORTHOGRAPHIC_SIZE * 2,
    }
  }

  setScaleMode(mode: ScaleMode): void {
    if (this.#disposed || this.#scaleMode === mode) return
    this.#scaleMode = mode
    const existing = [...this.#items.values()].map(rec => ({
      concept: rec.concept,
      x: rec.entity.transform.position2D.x,
      y: rec.entity.transform.position2D.y,
      selected: rec.id === this.#selectedId,
    }))
    this.#clearItems()
    let nextSelected: string | null = null
    for (const entry of existing) {
      const spawned = this.spawnConcept(entry.concept, { x: entry.x, y: entry.y }, { playSound: false })
      if (spawned && entry.selected) nextSelected = spawned
    }
    this.#selectedId = nextSelected
    this.#emit()
  }

  setGravity(id: GravityId): void {
    if (this.#disposed) return
    this.#gravity = id
    this.app.physics2d.gravity = { x: 0, y: GRAVITIES[id].y }
    this.#emit()
  }

  setCatalog(catalog: readonly WorldConcept[]): void {
    for (const c of catalog) {
      this.#catalog.set(c.name.toLowerCase(), c)
    }
  }

  spawnConcept(
    concept: WorldConcept,
    at?: { readonly x: number; readonly y: number },
    options?: { readonly playSound?: boolean },
  ): string | null {
    if (this.#disposed || this.#items.size >= MAX_ITEMS) return null
    const spec = computeBodySpec(concept, this.#scaleMode)
    const x = clamp(
      at?.x ?? ((this.#items.size % 5) - 2) * 0.9,
      -ARENA_HALF_WIDTH + spec.width / 2 + 0.1,
      ARENA_HALF_WIDTH - spec.width / 2 - 0.1,
    )
    const y = clamp(at?.y ?? 1.8, FLOOR_Y + spec.height / 2 + 0.15, 3.8)
    const id = `item-${this.#nextId++}`
    const entity = this.app.world.createEntity(id)
    entity.transform.position2D = new Vec2(x, y)
    entity.transform.localScale2D = new Vec2(spec.width / 2, spec.height / 2)

    if (spec.isStatic) {
      entity.addComponent(Rigidbody2D, { bodyType: 'static', mass: 0 })
    } else {
      entity.addComponent(Rigidbody2D, {
        bodyType: 'dynamic',
        mass: spec.mass,
        linearDamping: 0.18,
        angularDamping: 0.35,
      })
    }

    if (spec.shape === 'circle') {
      // `CircleCollider2D` multiplies `radius` by entity scale (`spec.width / 2`), so local radius 0.96 fits tightly.
      entity.addComponent(CircleCollider2D, {
        radius: 0.96,
        inlineMaterial: { friction: spec.friction, restitution: spec.restitution },
      })
    } else {
      // `BoxCollider2D` multiplies `size` by entity scale (`width / 2`, `height / 2`), so local 1.92 x 1.92 matches.
      entity.addComponent(BoxCollider2D, {
        size: { x: 1.92, y: 1.92 },
        inlineMaterial: { friction: spec.friction, restitution: spec.restitution },
      })
    }

    const sprite = entity.addComponent(SpriteRenderer)
    sprite.sortingLayer = 'Pieces'
    sprite.orderInLayer = 10 + (this.#nextId % 50)
    const tag = entity.addComponent(PlaygroundItem)
    tag.itemId = id

    const rec: ItemRecord = { id, entity, concept, spec, hasSprite: true }
    this.#items.set(id, rec)
    this.#attachSprite(concept.name, sprite)

    if (options?.playSound !== false) {
      this.#playSound(concept, 'impact', 0.55)
    }
    this.#selectedId = id
    this.#emit()
    return id
  }

  spawnProp(kind: PropKind, at?: { readonly x: number; readonly y: number }): string | null {
    if (this.#disposed) return null
    const id = `prop-${this.#nextId++}`
    const pal = playgroundPalette(this.#dark)
    if (kind === 'box') {
      const x = at?.x ?? 2.3
      const y = at?.y ?? FLOOR_Y + 0.08
      const width = 2.0
      const height = 1.25
      const wall = 0.14
      const bottom = this.#makeBar(`${id}-bottom`, x, y + wall / 2, width, wall, 0, pal.wood)
      const left = this.#makeBar(`${id}-left`, x - width / 2 + wall / 2, y + height / 2, wall, height, 0, pal.wood)
      const right = this.#makeBar(`${id}-right`, x + width / 2 - wall / 2, y + height / 2, wall, height, 0, pal.wood)
      for (const pair of [bottom, left, right]) {
        this.#propSprites.push({ sprite: pair[1].getComponent(SpriteRenderer)!, tone: 'wood' })
      }
      this.#props.push({
        id,
        name: 'box',
        entities: [...bottom, ...left, ...right],
        x,
        y: y + wall,
        width: width - wall * 2,
        height: height - wall,
      })
    } else if (kind === 'ramp') {
      const x = at?.x ?? -2.8
      const y = at?.y ?? FLOOR_Y + 0.8
      const ramp = this.#makeBar(`${id}-ramp`, x, y, 2.4, 0.2, -18, pal.ramp)
      this.#propSprites.push({ sprite: ramp[1].getComponent(SpriteRenderer)!, tone: 'ramp' })
      this.#props.push({ id, kind: 'ramp', entities: ramp })
    } else {
      const fx = at?.x ?? 0.2
      const fy = at?.y ?? FLOOR_Y + 0.8
      const base = this.#makeBar(`${id}-base`, fx, FLOOR_Y + 0.35, 0.36, 0.7, 0, pal.wood)
      const plank = this.app.world.createEntity(`${id}-plank`)
      plank.transform.position2D = new Vec2(fx, fy)
      plank.addComponent(Rigidbody2D, { bodyType: 'dynamic', mass: 4, linearDamping: 0.4, angularDamping: 0.4 })
      plank.addComponent(BoxCollider2D, { size: { x: 3.0, y: 0.18 }, inlineMaterial: { friction: 0.85, restitution: 0.1 } })
      const plankVisual = this.#makeShape(`${id}-plank-vis`, fx, fy, 3.0, 0.18, 0, pal.seesaw)
      this.#propSprites.push(
        { sprite: base[1].getComponent(SpriteRenderer)!, tone: 'wood' },
        { sprite: plankVisual.sprite, tone: 'seesaw' },
      )
      this.#props.push({
        id,
        kind: 'seesaw',
        entities: [...base, plank, plankVisual.entity],
        plank,
        plankVisual: plankVisual.entity,
        fulcrum: { x: fx, y: fy },
      })
    }
    this.#emit()
    return id
  }

  selectItem(id: string | null): void {
    this.#selectedId = id && this.#items.has(id) ? id : null
    this.#emit()
  }

  pointerDown(
    xPx: number,
    yPx: number,
    widthPx: number,
    heightPx: number,
    armedConcept?: WorldConcept | null,
    pickX = xPx,
    pickY = yPx,
  ): string | null {
    if (this.#disposed) return null
    const hit = this.app.twoD.pickAt(pickX, pickY)
    const itemTag = hit?.entity.getComponent(PlaygroundItem)
    if (itemTag && this.#items.has(itemTag.itemId)) {
      const rec = this.#items.get(itemTag.itemId)!
      this.#selectedId = rec.id
      this.#playSound(rec.concept, 'vocal', 0.85)
      if (!rec.spec.isStatic) {
        this.pointerUp()
        this.#drag = {
          id: rec.id,
          lastPos: { x: rec.entity.transform.position2D.x, y: rec.entity.transform.position2D.y },
          vel: { x: 0, y: 0 },
        }
        const rb = rec.entity.getComponent(Rigidbody2D)!
        rb.gravityScale = 0
        rb.linearVelocity = { x: 0, y: 0 }
      }
      this.#emit()
      return rec.id
    }
    if (!armedConcept) return null
    const world = this.pointerToWorld(xPx, yPx, widthPx, heightPx)
    return this.spawnConcept(armedConcept, world)
  }

  pointerMove(xPx: number, yPx: number, widthPx: number, heightPx: number): void {
    if (!this.#drag || this.#disposed) return
    const rec = this.#items.get(this.#drag.id)
    if (!rec || rec.entity.isDestroyed) {
      this.#drag = null
      return
    }
    const world = this.pointerToWorld(xPx, yPx, widthPx, heightPx)
    const nx = clamp(world.x, -ARENA_HALF_WIDTH + rec.spec.width / 2 + 0.08, ARENA_HALF_WIDTH - rec.spec.width / 2 - 0.08)
    const ny = clamp(world.y, FLOOR_Y + rec.spec.height / 2 + 0.08, 3.8)
    this.#drag.vel = {
      x: clamp((nx - this.#drag.lastPos.x) * 35, -MAX_FLING_SPEED, MAX_FLING_SPEED),
      y: clamp((ny - this.#drag.lastPos.y) * 35, -MAX_FLING_SPEED, MAX_FLING_SPEED),
    }
    this.#drag.lastPos = { x: nx, y: ny }
    rec.entity.getComponent(Rigidbody2D)!.teleport({ x: nx, y: ny })
  }

  pointerUp(): void {
    if (!this.#drag) return
    const { id, vel } = this.#drag
    const rec = this.#items.get(id)
    this.#drag = null
    if (rec && !rec.entity.isDestroyed) {
      const rb = rec.entity.getComponent(Rigidbody2D)!
      rb.gravityScale = 1
      rb.linearVelocity = vel
    }
    this.#emit()
  }

  bounceAll(): void {
    if (this.#disposed) return
    for (const rec of this.#items.values()) {
      if (rec.spec.isStatic || rec.entity.isDestroyed) continue
      rec.entity.getComponent(Rigidbody2D)!.addImpulse({ x: 0, y: Math.max(2.0, rec.spec.mass * 4.5) })
    }
  }

  loadPreset(preset: PresetId): void {
    if (this.#disposed) return
    this.#preset = preset
    this.#clearAll()
    if (preset === 'desk') {
      this.spawnProp('box', { x: 2.2, y: FLOOR_Y + 0.05 })
      this.#spawnByName('table', -1.8, FLOOR_Y + 0.75)
      this.#spawnByName('apple', -2.0, 0.2)
      this.#spawnByName('ball', 2.2, 0.4)
      this.#spawnByName('pencil', -1.3, 0.8)
    } else if (preset === 'animals') {
      this.#spawnByName('mouse', -3.0, -1.0)
      this.#spawnByName('cat', -1.2, -0.5)
      this.#spawnByName('cow', 0.8, 0.2)
      this.#spawnByName('elephant', 2.9, 0.8)
    }
    this.#emit()
  }

  clear(): void {
    if (this.#disposed) return
    this.#clearAll()
    this.#emit()
  }

  tick(dt: number): void {
    if (this.#disposed) return
    for (const prop of this.#props) {
      if ('kind' in prop && prop.kind === 'seesaw' && !prop.plank.isDestroyed) {
        const rb = prop.plank.getComponent(Rigidbody2D)!
        rb.teleport(prop.fulcrum)
        rb.linearVelocity = { x: 0, y: 0 }
        prop.plankVisual.transform.position2D = new Vec2(prop.fulcrum.x, prop.fulcrum.y)
        prop.plankVisual.transform.rotation2D = prop.plank.transform.rotation2D
      }
    }
    this.#emitTimer += dt
    if (this.#emitTimer >= 0.2) {
      this.#emitTimer = 0
      this.#emit()
    }
  }

  describeRelations(): SpatialRelation[] {
    const out: SpatialRelation[] = []
    const items = [...this.#items.values()].filter(r => !r.entity.isDestroyed)
    const boxes = this.#props.filter((p): p is BoxPropRecord => !('kind' in p))

    for (const item of items) {
      const p = item.entity.transform.position2D
      const bottom = p.y - item.spec.height / 2
      let insideBox = false
      for (const box of boxes) {
        const inX = p.x >= box.x - box.width / 2 && p.x <= box.x + box.width / 2
        const inY = p.y >= box.y && p.y <= box.y + box.height
        if (inX && inY) {
          insideBox = true
          out.push({
            subjectId: item.id,
            subject: item.concept.name,
            kind: 'inside',
            objectId: null,
            object: box.name,
            sentence: `The ${item.concept.name} is inside the ${box.name}.`,
          })
        }
      }
      if (!insideBox && Math.abs(bottom - FLOOR_Y) <= FLOOR_TOLERANCE && !item.spec.isStatic) {
        out.push({
          subjectId: item.id,
          subject: item.concept.name,
          kind: 'on_floor',
          objectId: null,
          object: 'floor',
          sentence: `The ${item.concept.name} is on the floor.`,
        })
      }
    }

    for (let i = 0; i < items.length; i += 1) {
      const a = items[i]!
      const pa = a.entity.transform.position2D
      const ahw = a.spec.width / 2
      const ahh = a.spec.height / 2
      for (let j = i + 1; j < items.length; j += 1) {
        const b = items[j]!
        const pb = b.entity.transform.position2D
        const bhw = b.spec.width / 2
        const bhh = b.spec.height / 2
        if (overlaps1D(pa.x - ahw, pa.x + ahw, pb.x - bhw, pb.x + bhw)) {
          if (!a.spec.isStatic && Math.abs(pa.y - ahh - (pb.y + bhh)) <= FLOOR_TOLERANCE) {
            out.push({
              subjectId: a.id,
              subject: a.concept.name,
              kind: 'on_top',
              objectId: b.id,
              object: b.concept.name,
              sentence: `The ${a.concept.name} is on top of the ${b.concept.name}.`,
            })
            continue
          }
          if (!b.spec.isStatic && Math.abs(pb.y - bhh - (pa.y + ahh)) <= FLOOR_TOLERANCE) {
            out.push({
              subjectId: b.id,
              subject: b.concept.name,
              kind: 'on_top',
              objectId: a.id,
              object: a.concept.name,
              sentence: `The ${b.concept.name} is on top of the ${a.concept.name}.`,
            })
            continue
          }
        }
        const dx = Math.abs(pa.x - pb.x) - (ahw + bhw)
        const dy = Math.abs(pa.y - pb.y) - (ahh + bhh)
        if (dx <= 0.1 && dy <= 0.1) {
          out.push({
            subjectId: a.id,
            subject: a.concept.name,
            kind: 'touching',
            objectId: b.id,
            object: b.concept.name,
            sentence: `The ${a.concept.name} is touching the ${b.concept.name}.`,
          })
        }
      }
    }
    return out
  }

  getSnapshot(): PlaygroundSnapshot {
    const relations = this.describeRelations()
    const sel = this.#selectedId ? this.#items.get(this.#selectedId) : null
    const selected: SpawnedItemState | null =
      sel && !sel.entity.isDestroyed
        ? {
            id: sel.id,
            concept: sel.concept,
            spec: sel.spec,
            x: sel.entity.transform.position2D.x,
            y: sel.entity.transform.position2D.y,
          }
        : null
    const selectedRelations = selected ? relations.filter(r => r.subjectId === selected.id || r.objectId === selected.id) : []
    return {
      scaleMode: this.#scaleMode,
      gravity: this.#gravity,
      preset: this.#preset,
      itemCount: this.#items.size,
      propCount: this.#props.length,
      selected,
      relations,
      selectedRelations,
    }
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    this.#clearAll()
    for (const handle of this.#spriteHandles.values()) handle.release()
    this.#spriteHandles.clear()
    this.#shapesAtlas.release()
    controllers.delete(this.app)
  }

  #makeShape(
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rotZ: number,
    color: RgbaColor,
    sortingLayer: (typeof PLAYGROUND_SORTING_LAYERS)[number] = 'Arena',
    frameName: 'solid' | 'rounded' = 'rounded',
  ): { entity: Entity; sprite: SpriteRenderer } {
    const e = this.app.world.createEntity(name)
    const sc = shapeScale(w, h)
    e.transform.position2D = new Vec2(x, y)
    e.transform.localScale2D = new Vec2(sc.x, sc.y)
    if (rotZ !== 0) e.transform.rotation2D = rotZ
    const sprite = e.addComponent(SpriteRenderer)
    sprite.sprite = this.#shapesAtlas
    sprite.frameName = frameName
    sprite.sortingLayer = sortingLayer
    sprite.color = color
    sprite.pickable = false
    return { entity: e, sprite }
  }

  #buildArena(): void {
    const pal = playgroundPalette(this.#dark)
    const cam = this.app.world.createEntity('camera')
    cam.transform.position2D = new Vec2(0, CAMERA_Y)
    cam.addComponent(Camera2D).orthographicSize = CAMERA_ORTHOGRAPHIC_SIZE
    this.#backdropSprite = this.#makeShape('backdrop', 0, CAMERA_Y, 28, 16, 0, pal.backdrop, 'Background', 'solid').sprite
    const floor = this.#makeBar(
      'floor',
      0,
      FLOOR_Y - WALL_THICKNESS / 2,
      ARENA_HALF_WIDTH * 2 + WALL_THICKNESS * 2,
      WALL_THICKNESS,
      0,
      pal.wood,
    )
    const left = this.#makeBar('wall-left', -ARENA_HALF_WIDTH - WALL_THICKNESS / 2, 0.4, WALL_THICKNESS, 10, 0, pal.wood)
    const right = this.#makeBar('wall-right', ARENA_HALF_WIDTH + WALL_THICKNESS / 2, 0.4, WALL_THICKNESS, 10, 0, pal.wood)
    this.#arenaSprites.push(
      floor[1]!.getComponent(SpriteRenderer)!,
      left[1]!.getComponent(SpriteRenderer)!,
      right[1]!.getComponent(SpriteRenderer)!,
    )
    const loop = this.app.world.createEntity('playground-loop')
    loop.addComponent(PlaygroundLoop)
  }

  #makeBar(name: string, x: number, y: number, w: number, h: number, rotZ: number, color: RgbaColor): [Entity, Entity] {
    const e = this.app.world.createEntity(name)
    e.transform.position2D = new Vec2(x, y)
    if (rotZ !== 0) e.transform.rotation2D = rotZ
    e.addComponent(Rigidbody2D, { bodyType: 'static', mass: 0 })
    e.addComponent(BoxCollider2D, { size: { x: w, y: h }, inlineMaterial: { friction: 0.72, restitution: 0.15 } })
    // Separate visual entity keeps `BoxCollider2D` unscaled.
    const vis = this.#makeShape(`${name}-vis`, x, y, w, h, rotZ, color).entity
    return [e, vis]
  }

  #spawnByName(name: string, x: number, y: number): void {
    const concept = this.#catalog.get(name.toLowerCase())
    if (concept) this.spawnConcept(concept, { x, y }, { playSound: false })
  }

  #attachSprite(name: string, renderer: SpriteRenderer): void {
    const existing = this.#spriteHandles.get(name)
    if (existing) {
      renderer.sprite = existing
      return
    }
    const etch = getEtch(this.app)
    if (!etch) return
    const handle = etch.loadSprite(name, { size: 256 })
    this.#spriteHandles.set(name, handle)
    renderer.sprite = handle
  }

  #playSound(concept: WorldConcept, event: 'vocal' | 'impact', volume: number): void {
    const etch = getEtch(this.app)
    if (!etch) return
    const { action, fallback } = soundActionFor(concept, event)
    void etch.playSound(concept.name, action, { fallback, volume })
  }

  #clearItems(): void {
    for (const rec of this.#items.values()) {
      if (!rec.entity.isDestroyed) rec.entity.destroy()
    }
    this.#items.clear()
    this.#selectedId = null
    this.#drag = null
  }

  #clearAll(): void {
    this.#clearItems()
    for (const prop of this.#props) {
      for (const e of prop.entities) {
        if (!e.isDestroyed) e.destroy()
      }
    }
    this.#props.length = 0
    this.#propSprites.length = 0
  }

  #emit(): void {
    this.#onChange?.(this.getSnapshot())
  }
}

export function createPlayground2D(app: App, options: PlaygroundOptions): Playground2DController {
  return new Playground2DController(app, options)
}
