import { Box, Info, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, DataView, EmptyState, IconButton, Input, Skeleton, Slider, ToggleGroup, useLoad } from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { etchBaseUrl, etchPictureUrl, taxonomyBaseUrl } from '../../api'
import { PhysicsStage3D } from '../../engine'
import type { GameComponentProps } from '../registry'
import { BUILTIN_WORLD_CONCEPTS, formatMass, formatSize, loadWorldCatalog } from '../world'
import {
  CAMERA_OPTIONS_3D,
  type CameraPreset3D,
  GRAVITIES_3D,
  GRAVITY_LIST_3D,
  type GravityId3D,
  PRESET_OPTIONS_3D,
  type PresetId3D,
  SCALE_OPTIONS_3D,
  type ScaleMode3D,
} from './modes'
import { createPlayground3D, type Playground3DController, type Playground3DSnapshot } from './simulation'

const CATEGORY_FILTERS = ['all', 'animals', 'food', 'furniture', 'toys', 'vehicles', 'nature'] as const

export type Playground3DViewProps = GameComponentProps & {
  /** Optional raw Havok WASM bytes for headless integration tests. */
  wasmBinary?: ArrayBuffer
}

export function Playground3DView({
  initialMode = 'toybox',
  initialPack = 'drawer',
  defaultLook,
  onExit,
  webgpuAvailable,
  wasmBinary,
}: Playground3DViewProps) {
  const startScale: ScaleMode3D = initialMode === 'real' ? 'real' : 'toybox'
  const startGravity: GravityId3D = initialMode === 'moon' ? 'moon' : initialMode === 'zero' ? 'zero' : 'earth'
  const startPreset: PresetId3D =
    initialPack === 'desk' ? 'desk' : initialPack === 'animals' ? 'animals' : initialPack === 'free' ? 'free' : 'drawer'

  const taxonomyUrl = taxonomyBaseUrl()
  const catalogLoad = useLoad({
    queryKey: ['world-catalog', taxonomyUrl],
    queryFn: () => loadWorldCatalog(taxonomyUrl),
  })
  const catalog = catalogLoad.status === 'ready' ? catalogLoad.data : BUILTIN_WORLD_CONCEPTS

  const [scaleMode, setScaleMode] = useState<ScaleMode3D>(startScale)
  const [gravity, setGravity] = useState<GravityId3D>(startGravity)
  const [preset, setPreset] = useState<PresetId3D>(startPreset)
  const [cameraPreset, setCameraPreset] = useState<CameraPreset3D>('front')
  const [drawerProgress, setDrawerProgress] = useState(startPreset === 'drawer' ? 1 : 0)
  const [category, setCategory] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [showInspector, setShowInspector] = useState(true)
  const [muted, setMuted] = useState(false)
  const [snapshot, setSnapshot] = useState<Playground3DSnapshot | null>(null)
  const controllerRef = useRef<Playground3DController | null>(null)
  const orbitDragRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    controllerRef.current?.setCatalog(catalog)
  }, [catalog])

  // Release any active camera orbit drag even if the pointer exits the stage element.
  useEffect(() => {
    const endOrbit = () => {
      orbitDragRef.current = null
    }
    window.addEventListener('pointerup', endOrbit)
    window.addEventListener('pointercancel', endOrbit)
    return () => {
      window.removeEventListener('pointerup', endOrbit)
      window.removeEventListener('pointercancel', endOrbit)
    }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalog.filter(c => {
      if (category !== 'all' && c.category.toLowerCase() !== category) return false
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false
      return true
    })
  }, [catalog, category, query])

  const activeGravity = GRAVITIES_3D[gravity]
  const drawerOpen = drawerProgress >= 0.5
  const hasDrawer = snapshot ? snapshot.hasDrawer : preset === 'drawer'

  return (
    <div className="flex min-h-screen flex-col gap-3 bg-background p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
          <div>
            <h1 className="type-heading">Physics Playground 3D</h1>
            <p className="type-caption text-muted-foreground">
              {scaleMode === 'real' ? 'Real scale' : 'Toybox scale'} · {activeGravity.title} gravity · {snapshot?.itemCount ?? 0} things
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowInspector(v => !v)}>
            <Info aria-hidden />
            {showInspector ? 'Hide inspector' : 'Inspector'}
          </Button>
          <IconButton label={muted ? 'Turn sound on' : 'Mute sound'} icon={muted ? VolumeX : Volume2} onClick={() => setMuted(m => !m)} />
          <Button size="sm" variant="outline" onClick={() => controllerRef.current?.bounceAll()}>
            <Sparkles aria-hidden />
            Bounce all
          </Button>
          <Button size="sm" variant="outline" onClick={() => controllerRef.current?.loadPreset(preset)}>
            <RotateCcw aria-hidden />
            Reset
          </Button>
        </div>
      </header>

      <div className={showInspector ? 'flex min-h-96 flex-1 flex-col gap-3 lg:flex-row' : 'flex min-h-96 flex-1 flex-col'}>
        <div
          className="relative min-h-96 flex-1"
          onPointerDown={e => {
            if (e.target instanceof HTMLButtonElement) return
            orbitDragRef.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerMove={e => {
            const last = orbitDragRef.current
            if (!last) return
            const dx = e.clientX - last.x
            const dy = e.clientY - last.y
            orbitDragRef.current = { x: e.clientX, y: e.clientY }
            controllerRef.current?.orbitBy(-dx * 0.008, dy * 0.006)
          }}
        >
          <PhysicsStage3D
            label="Physics Playground 3D"
            gravityY={activeGravity.y}
            etchBaseUrl={etchBaseUrl()}
            defaultLook={defaultLook}
            muted={muted}
            wasmBinary={wasmBinary}
            webgpuAvailable={webgpuAvailable}
            className="h-full min-h-96"
            onFrame={dt => controllerRef.current?.tick(dt)}
            onOpen={scene => {
              const controller = createPlayground3D(scene, {
                catalog,
                scaleMode,
                gravity,
                preset,
                cameraPreset,
                onChange: next => {
                  setSnapshot(next)
                  setDrawerProgress(next.drawerProgress)
                },
              })
              controllerRef.current = controller
              return () => {
                controller.dispose()
                controllerRef.current = null
              }
            }}
          />
        </div>

        {showInspector && (
          <aside
            aria-label="World inspector"
            className="grid content-start gap-3 rounded-surface border border-border bg-card p-4 lg:w-80 lg:shrink-0"
          >
            <h2 className="type-title">World inspector</h2>
            {snapshot?.selected ? (
              <div className="grid gap-2">
                <div className="flex items-center gap-3">
                  <img
                    src={etchPictureUrl(snapshot.selected.concept.name, 64, defaultLook)}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 shrink-0 object-contain"
                  />
                  <div>
                    <p className="type-label">{snapshot.selected.concept.name}</p>
                    {snapshot.selected.concept.pronunciation && (
                      <p className="type-caption text-muted-foreground">{snapshot.selected.concept.pronunciation}</p>
                    )}
                  </div>
                </div>
                {snapshot.selected.concept.description && (
                  <p className="type-body-sm text-muted-foreground">{snapshot.selected.concept.description}</p>
                )}
                <dl className="grid grid-cols-2 gap-2 type-body-sm">
                  <div>
                    <dt className="type-caption text-muted-foreground">Size</dt>
                    <dd>{formatSize(snapshot.selected.concept.world)}</dd>
                  </div>
                  <div>
                    <dt className="type-caption text-muted-foreground">Mass</dt>
                    <dd>{formatMass(snapshot.selected.concept.world?.mass_kg)}</dd>
                  </div>
                  <div>
                    <dt className="type-caption text-muted-foreground">Materials</dt>
                    <dd>{snapshot.selected.concept.world?.typical_materials.join(', ') || 'Unknown'}</dd>
                  </div>
                  <div>
                    <dt className="type-caption text-muted-foreground">Sound</dt>
                    <dd>{Object.values(snapshot.selected.concept.world!.sound_actions)[0] || 'None'}</dd>
                  </div>
                </dl>
                {snapshot.selected.concept.world && snapshot.selected.concept.world.affordances.length > 0 && (
                  <p className="type-caption text-muted-foreground">
                    Affordances: {snapshot.selected.concept.world.affordances.join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="type-body-sm text-muted-foreground">
                Pick a thing below to drop it into the 3D scene and inspect its Taxonomy world facts. Drag the stage to orbit.
              </p>
            )}
            <div className="grid gap-1 border-t border-border pt-3">
              <h3 className="type-label">Scene facts</h3>
              {snapshot && snapshot.relations.length > 0 ? (
                <ul className="grid gap-1 type-body-sm">
                  {(snapshot.selectedRelations.length > 0 ? snapshot.selectedRelations : snapshot.relations).slice(0, 6).map((rel, i) => (
                    <li key={`${rel.subjectId}-${rel.kind}-${rel.object}-${i}`}>{rel.sentence}</li>
                  ))}
                </ul>
              ) : (
                <p className="type-caption text-muted-foreground">No active contacts yet.</p>
              )}
            </div>
          </aside>
        )}
      </div>

      <footer className="grid gap-3 rounded-surface border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <ToggleGroup
            label="Scale"
            value={scaleMode}
            onChange={v => {
              const next = v as ScaleMode3D
              setScaleMode(next)
              controllerRef.current?.setScaleMode(next)
            }}
            options={[...SCALE_OPTIONS_3D]}
          />
          <ToggleGroup
            label="Gravity"
            value={gravity}
            onChange={v => {
              const next = v as GravityId3D
              setGravity(next)
              controllerRef.current?.setGravity(next)
            }}
            options={GRAVITY_LIST_3D.map(g => ({ value: g.id, label: g.title }))}
          />
          <ToggleGroup
            label="Scene"
            value={preset}
            onChange={v => {
              const next = v as PresetId3D
              setPreset(next)
              setDrawerProgress(next === 'drawer' ? 1 : 0)
              controllerRef.current?.loadPreset(next)
            }}
            options={[...PRESET_OPTIONS_3D]}
          />
          <ToggleGroup
            label="Camera"
            value={cameraPreset}
            onChange={v => {
              const next = v as CameraPreset3D
              setCameraPreset(next)
              controllerRef.current?.setCameraPreset(next)
            }}
            options={[...CAMERA_OPTIONS_3D]}
          />
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Props">
            <Button
              size="sm"
              variant="outline"
              disabled={!hasDrawer}
              onClick={() => {
                const next = drawerOpen ? 0 : 1
                setDrawerProgress(next)
                controllerRef.current?.setDrawerProgress(next)
              }}
            >
              {drawerOpen ? 'Close drawer' : 'Open drawer'}
            </Button>
            <div className="grid min-w-44 gap-1">
              <span className="type-caption text-muted-foreground">Drawer position</span>
              <Slider
                aria-label="Drawer position"
                hideValue
                disabled={!hasDrawer}
                min={0}
                max={1}
                step={0.01}
                value={drawerProgress}
                onChange={next => {
                  setDrawerProgress(next)
                  controllerRef.current?.setDrawerProgress(next)
                }}
              />
            </div>
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.spawnBox()}>
              <Box aria-hidden />
              Add box
            </Button>
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.clear()}>
              Clear
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Search concepts"
            placeholder="Find a thing to drop…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <ToggleGroup
            label="Category"
            value={category}
            onChange={setCategory}
            options={CATEGORY_FILTERS.map(cat => ({
              value: cat,
              label: cat === 'all' ? 'All' : cat[0]!.toUpperCase() + cat.slice(1),
            }))}
          />
        </div>

        <DataView
          state={catalogLoad}
          isEmpty={items => items.length === 0}
          skeleton={
            <div role="status" aria-label="Loading concepts" className="flex flex-wrap gap-2">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-9 w-24" />
            </div>
          }
          empty={<EmptyState title="No concepts available" />}
        >
          {() =>
            filtered.length > 0 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Concepts">
                {filtered.slice(0, 18).map(item => (
                  <Button key={item.name} size="sm" variant="outline" onClick={() => controllerRef.current?.spawnConcept(item)}>
                    <img
                      src={etchPictureUrl(item.name, 64, defaultLook)}
                      alt=""
                      width={20}
                      height={20}
                      className="size-5 shrink-0 object-contain"
                    />
                    {item.name}
                  </Button>
                ))}
              </div>
            ) : (
              <EmptyState title="No matching things">Try a different search or category.</EmptyState>
            )
          }
        </DataView>
      </footer>
    </div>
  )
}
