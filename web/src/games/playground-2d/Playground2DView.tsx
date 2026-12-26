import { twoD } from '@ignifx/2d'
import { audio } from '@ignifx/audio'
import { input } from '@ignifx/input'
import { physics2d } from '@ignifx/physics-2d'
import { Box, Info, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, IconButton, Input, ToggleGroup } from 'strata-react'
import { createEtchFetch, etchAssets, HoldToConfirmButton, IgnifxStage } from 'strata-react/game'
import { etchBaseUrl, etchPictureUrl, taxonomyBaseUrl } from '../../api'
import type { GameComponentProps } from '../registry'
import { isDarkTheme, stageClearColor, wrapShapesFetch } from '../shapes-atlas'
import { BUILTIN_WORLD_CONCEPTS, formatMass, formatSize, loadWorldCatalog, type WorldConcept } from '../world'
import { GRAVITIES, GRAVITY_LIST, type GravityId, PRESET_OPTIONS, type PresetId, SCALE_OPTIONS, type ScaleMode } from './modes'
import { createPlayground2D, PLAYGROUND_SORTING_LAYERS, type Playground2DController, type PlaygroundSnapshot } from './simulation'

const CATEGORY_FILTERS = ['all', 'animals', 'food', 'furniture', 'toys', 'vehicles', 'nature'] as const

export function Playground2DView({
  initialMode = 'toybox',
  initialPack = 'desk',
  defaultLook,
  onExit,
  webgpuAvailable,
}: GameComponentProps) {
  const startScale: ScaleMode = initialMode === 'real' ? 'real' : 'toybox'
  const startGravity: GravityId = initialMode === 'moon' ? 'moon' : initialMode === 'zero' ? 'zero' : 'earth'
  const startPreset: PresetId = initialPack === 'animals' ? 'animals' : initialPack === 'free' ? 'free' : 'desk'

  const [catalog, setCatalog] = useState<readonly WorldConcept[]>(BUILTIN_WORLD_CONCEPTS)
  const [scaleMode, setScaleMode] = useState<ScaleMode>(startScale)
  const [gravity, setGravity] = useState<GravityId>(startGravity)
  const [preset, setPreset] = useState<PresetId>(startPreset)
  const [category, setCategory] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [armedName, setArmedName] = useState<string>('apple')
  const [showInspector, setShowInspector] = useState(true)
  const [muted, setMuted] = useState(false)
  const [dark, setDark] = useState(isDarkTheme)
  const [snapshot, setSnapshot] = useState<PlaygroundSnapshot | null>(null)
  const controllerRef = useRef<Playground2DController | null>(null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const darkRef = useRef(dark)
  darkRef.current = dark

  useEffect(() => {
    const sync = () => setDark(isDarkTheme())
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    controllerRef.current?.setDarkTheme(dark)
  }, [dark])

  useEffect(() => {
    let active = true
    void loadWorldCatalog(taxonomyBaseUrl()).then(items => {
      if (!active) return
      setCatalog(items)
      controllerRef.current?.setCatalog(items)
    })
    return () => {
      active = false
    }
  }, [])

  // Release any active drag even when the pointer is released or cancelled outside the stage element.
  useEffect(() => {
    const endDrag = () => controllerRef.current?.pointerUp()
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    return () => {
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [])

  const extensions = useMemo(
    () => [
      twoD({ pixelsPerUnit: 128 }),
      physics2d(),
      audio(),
      input(),
      etchAssets({ baseUrl: etchBaseUrl(), defaultLook, isMuted: () => mutedRef.current }),
    ],
    [defaultLook],
  )
  const stageFetch = useMemo(() => wrapShapesFetch(createEtchFetch({ baseUrl: etchBaseUrl() })), [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalog.filter(c => {
      if (category !== 'all' && c.category.toLowerCase() !== category) return false
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false
      return true
    })
  }, [catalog, category, query])

  const armed = catalog.find(c => c.name === armedName)
  const activeGravity = GRAVITIES[gravity]

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden bg-background p-3">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
          <div>
            <h1 className="type-heading">Physics Playground 2D</h1>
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

      <div className={showInspector ? 'grid min-h-0 gap-3 lg:grid-cols-[1fr_19rem]' : 'grid min-h-0'}>
        <div
          className="relative min-h-0"
          onPointerDown={e => {
            if (e.target instanceof Element && e.target.closest('button')) return
            const rect = e.currentTarget.getBoundingClientRect()
            const canvas = e.currentTarget.querySelector('canvas')
            const scaleX = canvas && rect.width > 0 ? canvas.width / rect.width : 1
            const scaleY = canvas && rect.height > 0 ? canvas.height / rect.height : 1
            const x = e.clientX - rect.left
            const y = e.clientY - rect.top
            controllerRef.current?.pointerDown(x, y, rect.width, rect.height, armed, x * scaleX, y * scaleY)
          }}
          onPointerMove={e => {
            const rect = e.currentTarget.getBoundingClientRect()
            controllerRef.current?.pointerMove(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height)
          }}
        >
          <IgnifxStage
            label="Physics Playground 2D"
            extensions={extensions}
            settings={{
              rendering: { clearColor: stageClearColor(dark) },
              sortingLayers: { sortingLayers: [...PLAYGROUND_SORTING_LAYERS] },
              physics2d: { gravity: { x: 0, y: activeGravity.y } },
            }}
            fetch={stageFetch}
            muted={muted}
            webgpuAvailable={webgpuAvailable}
            className="size-full min-h-0"
            setup={async app => {
              const controller = createPlayground2D(app, {
                catalog,
                scaleMode,
                gravity,
                preset,
                dark: darkRef.current,
                onChange: setSnapshot,
              })
              controllerRef.current = controller
              await controller.ready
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
            className="grid min-h-0 content-start gap-3 overflow-y-auto rounded-surface border border-border bg-card p-3"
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
                Tap any object to inspect its Taxonomy world facts, or tap empty space to drop the selected thing.
              </p>
            )}
            <div className="grid gap-1 border-t border-border pt-3">
              <h3 className="type-label">Scene facts</h3>
              {snapshot && snapshot.relations.length > 0 ? (
                <ul className="grid gap-1 type-body-sm">
                  {(snapshot.selectedRelations.length > 0 ? snapshot.selectedRelations : snapshot.relations).slice(0, 6).map((rel, i) => (
                    <li key={`${rel.subject}-${rel.kind}-${rel.object}-${i}`}>{rel.sentence}</li>
                  ))}
                </ul>
              ) : (
                <p className="type-caption text-muted-foreground">No active contacts yet.</p>
              )}
            </div>
          </aside>
        )}
      </div>

      <footer className="grid gap-2 rounded-surface border border-border bg-card p-3">
        <div className="flex flex-wrap items-end gap-3">
          <ToggleGroup
            label="Scale"
            value={scaleMode}
            onChange={v => {
              const next = v as ScaleMode
              setScaleMode(next)
              controllerRef.current?.setScaleMode(next)
            }}
            options={[...SCALE_OPTIONS]}
          />
          <ToggleGroup
            label="Gravity"
            value={gravity}
            onChange={v => {
              const next = v as GravityId
              setGravity(next)
              controllerRef.current?.setGravity(next)
            }}
            options={GRAVITY_LIST.map(g => ({ value: g.id, label: g.title }))}
          />
          <ToggleGroup
            label="Scene"
            value={preset}
            onChange={v => {
              const next = v as PresetId
              setPreset(next)
              controllerRef.current?.loadPreset(next)
            }}
            options={[...PRESET_OPTIONS]}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Props">
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.spawnProp('box')}>
              <Box aria-hidden />
              Add box
            </Button>
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.spawnProp('ramp')}>
              Add ramp
            </Button>
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.spawnProp('seesaw')}>
              Add seesaw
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

        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Concepts">
          {filtered.slice(0, 18).map(item => (
            <button
              key={item.name}
              type="button"
              aria-pressed={armed?.name === item.name}
              onClick={() => {
                setArmedName(item.name)
                controllerRef.current?.spawnConcept(item)
              }}
              className="flex shrink-0 items-center gap-2 rounded-surface border border-border bg-background px-2.5 py-1 type-body-sm"
            >
              <img src={etchPictureUrl(item.name, 64, defaultLook)} alt="" width={24} height={24} className="size-6 object-contain" />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
