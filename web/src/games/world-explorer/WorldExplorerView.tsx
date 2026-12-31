import { ArrowDown, ArrowUp, Compass, CornerUpLeft, CornerUpRight, DoorOpen, Layers, Navigation, Sun } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, ButtonLink, DataView, EmptyState, format, NativeSelect, Slider, TagLozenge, ToggleGroup, useLoad } from 'strata-react'
import { api, keys, type WorldBuildingMeta, type WorldDistrictSlice, type WorldInteriorPayload, type WorldPlacedBuilding } from '../../api'
import { type Vec3Tuple, type WorldPickHit, type WorldScene, WorldStage } from '../../engine'
import { dayAt, type SeasonId, SKY_PRESETS } from '../../town'
import { GamePage } from '../../screens/GamePage'
import { FLOATING } from '../../screens/immersive'
import { Loading } from '../../screens/Loading'
import { Notice } from '../../screens/Notice'
import { findGame, type GameComponentProps } from '../registry'
import {
  type BirdsEyeState,
  birdsEyeCameraPose,
  type CameraPose,
  cameraPoseToEngine,
  currentRoomOf,
  enterBuildingState,
  evaluateContainerState,
  type ExplorerMode,
  focusOnBuilding,
  focusOnDistrict,
  formatMinutes,
  initialBirdsEye,
  interiorCameraPose,
  type InteriorState,
  lookStreet,
  nearbyEnterableDoor,
  orbitBirdsEye,
  setFixtureOpenness,
  stepInteriorWalk,
  stepStreetWalk,
  streetCameraPose,
  streetStartState,
  type StreetState,
  zoomBirdsEye,
} from './navigation'
import { buildBuildingInterior, buildTownExterior, type ExteriorSceneController, type InteriorSceneController } from './scene-builder'

async function fetchTown(complexity: number): Promise<WorldDistrictSlice> {
  return api.get('/api/world/town', { query: { complexity: String(complexity) } })
}

async function fetchInterior(buildingId: string): Promise<WorldInteriorPayload> {
  return api.get('/api/world/buildings/{building_id}/interior', {
    path: { building_id: buildingId },
  })
}

function conceptQueryName(conceptId: string): string {
  return conceptId.split(':').at(-1)!.replaceAll('_', ' ').trim()
}

function setPose(scene: WorldScene | null, pose: CameraPose, smooth = 0, offset: Vec3Tuple = [0, 0, 0]): void {
  const p = cameraPoseToEngine(pose)
  scene?.setCamera(
    [p.from[0] - offset[0], p.from[1], p.from[2] - offset[2]],
    [p.at[0] - offset[0], p.at[1], p.at[2] - offset[2]],
    p.fov,
    smooth,
  )
}

function buildingBadge(meta: WorldBuildingMeta): { name: string; slot: number } {
  if (meta.game_slug) return { name: meta.game_slug, slot: 2 }
  if (!meta.enterable) return { name: 'Exterior', slot: 0 }
  return meta.contents_known ? { name: 'Enterable', slot: 1 } : { name: 'Unpopulated', slot: 3 }
}

function assetLabel(building: WorldPlacedBuilding): string {
  return building.asset.variant ? `${building.asset.etch_name} (${building.asset.variant})` : building.asset.etch_name!
}

export function WorldExplorerView({
  initialMode = 'birdseye',
  initialPack = 'market-town',
  playerId,
  onExit,
  webgpuAvailable,
}: GameComponentProps) {
  const [complexity, setComplexity] = useState(3)
  const [loadedSlice, setLoadedSlice] = useState<WorldDistrictSlice | null>(null)
  const townLoad = useLoad({
    queryKey: keys.worldTown(complexity),
    queryFn: () => fetchTown(complexity),
  })

  // Keep the mounted WebGPU scene alive while switching complexity tiers instead of unmounting to a skeleton.
  useEffect(() => {
    if (townLoad.status === 'ready') setLoadedSlice(townLoad.data)
  }, [townLoad])

  const detailError = loadedSlice && townLoad.status === 'error' ? townLoad.message : null

  if (loadedSlice) {
    return (
      <WorldExplorerLoaded
        slice={loadedSlice}
        complexity={complexity}
        detailError={detailError}
        onComplexityChange={setComplexity}
        initialMode={initialMode === 'street' ? 'street' : initialMode === 'interior' ? 'interior' : 'birdseye'}
        initialBuildingId={initialMode === 'interior' ? initialPack : null}
        playerId={playerId}
        onExit={onExit}
        webgpuAvailable={webgpuAvailable}
      />
    )
  }

  return (
    <GamePage title="Market World" onExit={onExit}>
      <DataView
        state={townLoad}
        isEmpty={() => false}
        skeleton={<Loading slug="world" title="Market World" share={0.25} inPage />}
        empty={<EmptyState title="No world data">Market Town has no districts yet.</EmptyState>}
      >
        {() => null /* the town is drawn above as soon as it is kept */}
      </DataView>
    </GamePage>
  )
}

type WorldExplorerLoadedProps = {
  slice: WorldDistrictSlice
  complexity: number
  detailError: string | null
  onComplexityChange: (tier: number) => void
  initialMode: ExplorerMode
  initialBuildingId: string | null
  playerId?: number
  onExit: () => void
  webgpuAvailable?: boolean
}

function WorldExplorerLoaded({
  slice,
  complexity,
  detailError,
  onComplexityChange,
  initialMode,
  initialBuildingId,
  playerId,
  onExit,
  webgpuAvailable,
}: WorldExplorerLoadedProps) {
  const validInitialBuildingId = initialBuildingId && slice.town.buildings.some(b => b.id === initialBuildingId) ? initialBuildingId : null
  const [mode, setMode] = useState<ExplorerMode>(initialMode === 'interior' && !validInitialBuildingId ? 'birdseye' : initialMode)
  const [showPlaces, setShowPlaces] = useState(true)
  const [districtFilter, setDistrictFilter] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<string>(validInitialBuildingId ?? 'house_42')
  const [minutes, setMinutes] = useState(660)
  const [season, setSeason] = useState<SeasonId>('spring')
  const [conceptSummary, setConceptSummary] = useState<string | null>(null)
  const [birdsEye, setBirdsEye] = useState<BirdsEyeState>(initialBirdsEye)
  const [street, setStreet] = useState<StreetState>(() => streetStartState(slice))
  const [interior, setInterior] = useState<InteriorState | null>(null)
  const [interiorPayload, setInteriorPayload] = useState<WorldInteriorPayload | null>(null)
  const [interiorError, setInteriorError] = useState<string | null>(null)
  const [interiorLoading, setInteriorLoading] = useState(false)

  const sceneRef = useRef<WorldScene | null>(null)
  const builtSliceRef = useRef<WorldDistrictSlice | null>(null)
  const exteriorCtrlRef = useRef<ExteriorSceneController | null>(null)
  const interiorCtrlRef = useRef<InteriorSceneController | null>(null)
  const requestSeqRef = useRef(0)
  const keysDownRef = useRef<Set<string>>(new Set())
  const sliceRef = useRef(slice)
  const birdsEyeRef = useRef(birdsEye)
  const modeRef = useRef(mode)
  const streetRef = useRef(street)
  const interiorRef = useRef(interior)
  const payloadRef = useRef(interiorPayload)
  const minutesRef = useRef(minutes)
  const seasonRef = useRef(season)
  sliceRef.current = slice
  birdsEyeRef.current = birdsEye
  modeRef.current = mode
  streetRef.current = street
  interiorRef.current = interior
  payloadRef.current = interiorPayload
  minutesRef.current = minutes
  seasonRef.current = season

  const selectedBuilding = useMemo(() => slice.town.buildings.find(b => b.id === selectedId)!, [slice.town.buildings, selectedId])
  const selectedMeta = slice.buildings_meta[selectedBuilding.id]!
  const selectedGame = useMemo(() => findGame(selectedMeta.game_slug ?? undefined), [selectedMeta.game_slug])
  const visibleBuildings = useMemo(
    () =>
      districtFilter === 'all'
        ? slice.town.buildings
        : slice.town.buildings.filter(b => slice.buildings_meta[b.id]!.district === districtFilter),
    [slice.town.buildings, slice.buildings_meta, districtFilter],
  )
  const nearbyDoor = useMemo(() => nearbyEnterableDoor(street, slice), [street, slice])
  const activeLocation = SKY_PRESETS[season]
  const activeLight = useMemo(() => dayAt(minutes, activeLocation), [minutes, activeLocation])

  // Optional non-blocking live Taxonomy lookup for the selected building's concept.
  useEffect(() => {
    const queryName = conceptQueryName(selectedMeta.concept_id)
    let cancelled = false
    setConceptSummary(null)
    fetch(api.url(`/api/taxonomy/v1/find?name=${encodeURIComponent(queryName)}`))
      .then(res => (res.ok ? (res.json() as Promise<{ description?: string }>) : null))
      .then(data => {
        if (!cancelled && data?.description) setConceptSummary(data.description)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [selectedMeta.concept_id])

  const mountExterior = useCallback((scene: WorldScene, targetSlice: WorldDistrictSlice) => {
    exteriorCtrlRef.current?.dispose()
    const ctrl = buildTownExterior(scene, targetSlice)
    exteriorCtrlRef.current = ctrl
    builtSliceRef.current = targetSlice
    ctrl.applySky(minutesRef.current, SKY_PRESETS[seasonRef.current])
  }, [])

  const applyExteriorPose = useCallback((scene: WorldScene) => {
    const pose = modeRef.current === 'street' ? streetCameraPose(streetRef.current) : birdsEyeCameraPose(birdsEyeRef.current)
    setPose(scene, pose, 0, exteriorCtrlRef.current?.originOffset())
  }, [])

  const enterBuilding = useCallback(async (buildingId: string) => {
    const seq = ++requestSeqRef.current
    setInteriorLoading(true)
    setInteriorError(null)
    try {
      const payload = await fetchInterior(buildingId)
      if (seq !== requestSeqRef.current) return
      const nextState = enterBuildingState(payload)
      setInteriorPayload(payload)
      setInterior(nextState)
      setSelectedId(buildingId)
      setMode('interior')
      const scene = sceneRef.current
      if (scene) {
        exteriorCtrlRef.current?.dispose()
        exteriorCtrlRef.current = null
        builtSliceRef.current = null
        interiorCtrlRef.current = buildBuildingInterior(scene, payload, nextState.openness, sliceRef.current.complexity)
        setPose(scene, interiorCameraPose(nextState), 0)
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return
      setInteriorError((err as Error).message)
    } finally {
      if (seq === requestSeqRef.current) setInteriorLoading(false)
    }
  }, [])

  const leaveToExterior = useCallback(
    (targetMode: 'birdseye' | 'street', focusBuilding: WorldPlacedBuilding) => {
      requestSeqRef.current += 1
      setInteriorLoading(false)
      const scene = sceneRef.current
      if (scene) mountExterior(scene, slice)
      interiorCtrlRef.current = null
      setInterior(null)
      setInteriorPayload(null)
      setInteriorError(null)
      if (targetMode === 'street') {
        const nextStreet = streetStartState(slice, slice.buildings_meta[focusBuilding.id]!.approach_node_id)
        setStreet(nextStreet)
        setMode('street')
        setPose(scene, streetCameraPose(nextStreet), 0.55, exteriorCtrlRef.current?.originOffset())
      } else {
        const nextBirds = focusOnBuilding(birdsEye, focusBuilding)
        setBirdsEye(nextBirds)
        setMode('birdseye')
        setPose(scene, birdsEyeCameraPose(nextBirds), 0.65, exteriorCtrlRef.current?.originOffset())
      }
      exteriorCtrlRef.current?.syncView(targetMode)
    },
    [slice, birdsEye, mountExterior],
  )

  useEffect(() => {
    if (validInitialBuildingId) {
      void enterBuilding(validInitialBuildingId)
    }
    return () => {
      requestSeqRef.current += 1
      exteriorCtrlRef.current?.dispose()
      exteriorCtrlRef.current = null
    }
  }, [validInitialBuildingId, enterBuilding])

  // Rebuild exterior fixtures/LODs cleanly when a new complexity slice arrives while outdoors.
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || modeRef.current === 'interior' || builtSliceRef.current === slice) return
    mountExterior(scene, slice)
    applyExteriorPose(scene)
    exteriorCtrlRef.current?.syncView(modeRef.current)
  }, [slice, mountExterior, applyExteriorPose])

  const onMove = useCallback(
    (forward: number, right: number, turn = 0) => {
      if (modeRef.current === 'street') {
        const next = stepStreetWalk(streetRef.current, { forward, right, turn }, 0.14, slice)
        setStreet(next)
        setPose(sceneRef.current, streetCameraPose(next), 0, exteriorCtrlRef.current?.originOffset())
      } else {
        const next = stepInteriorWalk(interiorRef.current!, { forward, right, turn }, 0.14, payloadRef.current!)
        setInterior(next)
        setPose(sceneRef.current, interiorCameraPose(next), 0)
      }
    },
    [slice],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      keysDownRef.current.add(k)
      if (k === 'e' && modeRef.current === 'street') {
        const door = nearbyEnterableDoor(streetRef.current, sliceRef.current)
        if (door) void enterBuilding(door.id)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.key.toLowerCase())
    }
    const clearKeys = () => {
      keysDownRef.current.clear()
    }
    const onVisibility = () => {
      if (document.hidden) clearKeys()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clearKeys)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clearKeys)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enterBuilding])

  const handleReady = useCallback(
    (scene: WorldScene) => {
      sceneRef.current = scene
      if (modeRef.current === 'interior' && payloadRef.current && interiorRef.current) {
        interiorCtrlRef.current = buildBuildingInterior(
          scene,
          payloadRef.current,
          interiorRef.current.openness,
          sliceRef.current.complexity,
        )
        setPose(scene, interiorCameraPose(interiorRef.current), 0)
      } else {
        mountExterior(scene, sliceRef.current)
        applyExteriorPose(scene)
        exteriorCtrlRef.current?.syncView(modeRef.current)
      }
    },
    [mountExterior, applyExteriorPose],
  )

  const handleFrame = useCallback(
    (dt: number) => {
      interiorCtrlRef.current?.step?.(dt)
      const shift = exteriorCtrlRef.current?.stepFrame(modeRef.current)
      if (shift?.shifted && modeRef.current === 'street') {
        setPose(sceneRef.current, streetCameraPose(streetRef.current), 0, shift.origin)
      }
      const pressed = keysDownRef.current
      const fwd = (pressed.has('w') || pressed.has('arrowup') ? 1 : 0) - (pressed.has('s') || pressed.has('arrowdown') ? 1 : 0)
      const right = (pressed.has('d') ? 1 : 0) - (pressed.has('a') ? 1 : 0)
      const turn = (pressed.has('arrowright') ? 1 : 0) - (pressed.has('arrowleft') ? 1 : 0)
      if (fwd === 0 && right === 0 && turn === 0) return
      if (modeRef.current === 'street') {
        const next = stepStreetWalk(streetRef.current, { forward: fwd, right, turn }, dt, slice)
        setStreet(next)
        setPose(sceneRef.current, streetCameraPose(next), 0, exteriorCtrlRef.current?.originOffset())
      } else if (modeRef.current === 'interior' && interiorRef.current && payloadRef.current) {
        const next = stepInteriorWalk(interiorRef.current, { forward: fwd, right, turn }, dt, payloadRef.current)
        setInterior(next)
        setPose(sceneRef.current, interiorCameraPose(next), 0)
      }
    },
    [slice],
  )

  const handleDrag = useCallback((dx: number, dy: number) => {
    if (modeRef.current === 'birdseye') {
      setBirdsEye(prev => {
        const next = orbitBirdsEye(prev, dx, dy)
        setPose(sceneRef.current, birdsEyeCameraPose(next), 0, exteriorCtrlRef.current?.originOffset())
        return next
      })
    } else if (modeRef.current === 'street') {
      setStreet(prev => {
        const next = lookStreet(prev, dx, dy)
        setPose(sceneRef.current, streetCameraPose(next), 0, exteriorCtrlRef.current?.originOffset())
        return next
      })
    } else {
      setInterior(prev => {
        if (!prev) return null
        const next = { ...prev, yawDeg: prev.yawDeg - dx * 0.28, pitchDeg: Math.max(-35, Math.min(35, prev.pitchDeg - dy * 0.2)) }
        setPose(sceneRef.current, interiorCameraPose(next), 0)
        return next
      })
    }
  }, [])

  const handleZoom = useCallback(
    (deltaY: number) => {
      if (modeRef.current !== 'birdseye') return
      const { state: next, shouldEnterStreet } = zoomBirdsEye(birdsEye, deltaY)
      if (shouldEnterStreet) {
        const nextStreet = streetStartState(slice, selectedMeta.approach_node_id)
        setStreet(nextStreet)
        setMode('street')
        setPose(sceneRef.current, streetCameraPose(nextStreet), 0.5, exteriorCtrlRef.current?.originOffset())
        exteriorCtrlRef.current?.syncView('street')
        return
      }
      setBirdsEye(next)
      setPose(sceneRef.current, birdsEyeCameraPose(next), 0, exteriorCtrlRef.current?.originOffset())
      exteriorCtrlRef.current?.syncView('birdseye')
    },
    [birdsEye, slice, selectedMeta.approach_node_id],
  )

  const handlePick = useCallback(
    (hit: WorldPickHit) => {
      if (hit.kind !== 'target') return
      if (hit.target.kind === 'building') {
        setSelectedId(hit.target.id)
        const found = slice.town.buildings.find(b => b.id === hit.target.id)!
        if (modeRef.current === 'birdseye') {
          const next = focusOnBuilding(birdsEye, found)
          setBirdsEye(next)
          setPose(sceneRef.current, birdsEyeCameraPose(next), 0.6, exteriorCtrlRef.current?.originOffset())
          exteriorCtrlRef.current?.syncView('birdseye')
        }
      } else if (hit.target.kind === 'door' && hit.target.id === 'exit_door') {
        leaveToExterior('street', selectedBuilding)
      }
    },
    [slice.town.buildings, birdsEye, leaveToExterior, selectedBuilding],
  )

  const handleTimeChange = (nextMinutes: number) => {
    setMinutes(nextMinutes)
    exteriorCtrlRef.current?.applySky(nextMinutes, SKY_PRESETS[seasonRef.current])
  }

  const handleSeasonChange = (nextSeason: SeasonId) => {
    setSeason(nextSeason)
    seasonRef.current = nextSeason
    exteriorCtrlRef.current?.applySky(minutesRef.current, SKY_PRESETS[nextSeason])
  }

  const handleDrawerChange = (fixtureId: string, openness01: number) => {
    setInterior(prev => setFixtureOpenness(prev!, fixtureId, openness01))
    interiorCtrlRef.current?.setOpenness(fixtureId, openness01)
  }

  const initialPose = useMemo(() => cameraPoseToEngine(birdsEyeCameraPose(initialBirdsEye())), [])
  const sceneOptions = useMemo(
    () => ({
      initialFrom: initialPose.from,
      initialAt: initialPose.at,
      fov: initialPose.fov,
    }),
    [initialPose],
  )

  const activeRoom = interior && interiorPayload ? currentRoomOf(interior, interiorPayload) : null

  const where =
    mode === 'interior' && interiorPayload && activeRoom
      ? `${interiorPayload.name} · ${activeRoom.name}`
      : mode === 'street'
        ? 'Street View'
        : "Bird's Eye"
  const problem = [detailError, interiorError].filter(Boolean).join(' ')

  return (
    <GamePage
      title="Market World"
      onExit={onExit}
      controls={
        <>
          {mode !== 'interior' ? (
            <ToggleGroup
              label="View mode"
              size="sm"
              value={mode}
              onChange={next => leaveToExterior(next === 'street' ? 'street' : 'birdseye', selectedBuilding)}
              options={[
                { value: 'birdseye', label: "Bird's Eye" },
                { value: 'street', label: 'Street View' },
              ]}
            />
          ) : (
            <Button size="sm" variant="ghost" onClick={() => leaveToExterior('street', selectedBuilding)}>
              <DoorOpen aria-hidden />
              Step Outside
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-label={showPlaces ? 'Hide places' : 'Show places'}
            aria-pressed={showPlaces}
            onClick={() => setShowPlaces(v => !v)}
          >
            <Layers aria-hidden />
          </Button>
        </>
      }
    >
      {/* The town takes the window, but for the panel while that is open: below on an upright screen, beside on any other. */}
      <div className={`absolute inset-0 -z-10 ${showPlaces ? 'portrait:bottom-[45%] landscape:end-[min(21rem,45%)]' : ''}`}>
        <WorldStage
          label={`${slice.name} 3D world explorer`}
          options={sceneOptions}
          webgpuAvailable={webgpuAvailable}
          onReady={handleReady}
          onFrame={handleFrame}
          onPick={handlePick}
          onDrag={handleDrag}
          onZoom={handleZoom}
          className="size-full touch-none"
        />
        {problem && <Notice text={problem} />}
        {mode !== 'birdseye' && (
          <div
            role="group"
            aria-label="Walk"
            className={`${FLOATING} absolute inset-x-2 bottom-2 mx-auto flex w-fit flex-wrap items-center justify-center gap-1 p-1`}
          >
            {mode === 'street' ? (
              <>
                <Button size="sm" variant="ghost" aria-label="Turn Left" onClick={() => onMove(0, 0, -1)}>
                  <CornerUpLeft aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" aria-label="Forward" onClick={() => onMove(1, 0, 0)}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" aria-label="Back" onClick={() => onMove(-1, 0, 0)}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" aria-label="Turn Right" onClick={() => onMove(0, 0, 1)}>
                  <CornerUpRight aria-hidden />
                </Button>
                {nearbyDoor && (
                  <Button size="sm" onClick={() => void enterBuilding(nearbyDoor.id)}>
                    <DoorOpen aria-hidden />
                    Enter {nearbyDoor.label}
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => onMove(1, 0, 0)}>
                  <ArrowUp aria-hidden />
                  Step In
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onMove(-1, 0, 0)}>
                  <ArrowDown aria-hidden />
                  Step Back
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {showPlaces && (
        <aside
          aria-label="Places"
          className={`${FLOATING} absolute flex flex-col gap-3 overflow-y-auto p-3 portrait:inset-x-2 portrait:bottom-2 portrait:h-[calc(45%-1rem)] landscape:end-2 landscape:bottom-2 landscape:top-16 landscape:w-[calc(min(21rem,45%)-1rem)] landscape:lg:top-2`}
        >
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
            <Compass className="size-4 text-muted-foreground" aria-hidden />
            <span>{slice.name}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{where}</span>
            <TagLozenge name={slice.world_revision} slot={0} />
            <span className="text-xs text-muted-foreground">{format.integer(slice.chunks.length)} chunks</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36 shrink-0">
              <NativeSelect
                aria-label="District"
                value={districtFilter}
                onChange={ev => {
                  const nextDistrict = ev.target.value
                  setDistrictFilter(nextDistrict)
                  const found = slice.districts.find(d => d.id === nextDistrict)
                  if (found && mode === 'birdseye') {
                    const next = focusOnDistrict(birdsEye, found)
                    setBirdsEye(next)
                    setPose(sceneRef.current, birdsEyeCameraPose(next), 0.65, exteriorCtrlRef.current?.originOffset())
                    exteriorCtrlRef.current?.syncView('birdseye')
                  }
                }}
              >
                <option value="all">All districts</option>
                {slice.districts.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="w-28 shrink-0">
              <NativeSelect aria-label="Season" value={season} onChange={ev => handleSeasonChange(ev.target.value as SeasonId)}>
                <option value="spring">Spring</option>
                <option value="summer">Summer</option>
                <option value="autumn">Autumn</option>
                <option value="winter">Winter</option>
              </NativeSelect>
            </div>

            <div className="w-36 shrink-0">
              <NativeSelect
                aria-label="Town detail"
                value={String(complexity)}
                onChange={ev => onComplexityChange(Number(ev.target.value))}
              >
                <option value="1">Simple</option>
                <option value="2">Standard</option>
                <option value="3">Detailed</option>
                <option value="4">Ornate</option>
                <option value="5">Showcase</option>
              </NativeSelect>
            </div>

            <div className="flex items-center gap-2">
              <Sun className="size-4 text-muted-foreground" aria-hidden />
              <Slider
                aria-label="Time of day"
                hideValue
                min={0}
                max={1439}
                step={15}
                value={minutes}
                onChange={handleTimeChange}
                className="w-20 sm:w-24"
              />
              <span className="w-12 text-xs tabular-nums text-muted-foreground">{formatMinutes(minutes)}</span>
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="type-caption font-semibold uppercase tracking-wide text-muted-foreground">Places</h2>
            <div className="flex flex-col gap-1">
              {visibleBuildings.map(b => {
                const meta = slice.buildings_meta[b.id]!
                const tag = buildingBadge(meta)
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      if (mode === 'interior') {
                        if (meta.enterable) void enterBuilding(b.id)
                        else {
                          setSelectedId(b.id)
                          leaveToExterior('birdseye', b)
                        }
                      } else if (mode === 'birdseye') {
                        setSelectedId(b.id)
                        const next = focusOnBuilding(birdsEye, b)
                        setBirdsEye(next)
                        setPose(sceneRef.current, birdsEyeCameraPose(next), 0.65, exteriorCtrlRef.current?.originOffset())
                        exteriorCtrlRef.current?.syncView('birdseye')
                      } else {
                        setSelectedId(b.id)
                        const next = streetStartState(slice, meta.approach_node_id)
                        setStreet(next)
                        setPose(sceneRef.current, streetCameraPose(next), 0.55, exteriorCtrlRef.current?.originOffset())
                        exteriorCtrlRef.current?.syncView('street')
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-surface border px-2.5 py-2 text-left text-sm transition ${
                      b.id === selectedBuilding.id ? 'border-accent bg-muted text-foreground' : 'border-transparent hover:bg-background'
                    }`}
                  >
                    <span className="truncate font-medium">{b.label}</span>
                    <TagLozenge name={tag.name} slot={tag.slot} />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">{selectedBuilding.label}</h3>
            <p className="text-xs text-muted-foreground">{selectedMeta.summary}</p>
            {conceptSummary && <p className="text-xs text-muted-foreground">Taxonomy: {conceptSummary}</p>}
            <p className="font-mono text-xs text-muted-foreground">{selectedMeta.instance_id}</p>
            <p className="text-xs text-muted-foreground">Etch: {assetLabel(selectedBuilding)}</p>
            {mode !== 'interior' && (
              <p className="text-xs text-muted-foreground">
                {activeLocation.label} · Sunrise {formatMinutes(activeLight.sky.sun.sunriseMinutes)} · Sunset{' '}
                {formatMinutes(activeLight.sky.sun.sunsetMinutes)} · {activeLight.sky.moon.phaseName}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {mode !== 'street' && (
                <Button size="sm" variant="outline" onClick={() => leaveToExterior('street', selectedBuilding)}>
                  <Navigation aria-hidden />
                  Drop to Street
                </Button>
              )}
              {selectedMeta.enterable && mode !== 'interior' && (
                <Button size="sm" disabled={interiorLoading} onClick={() => void enterBuilding(selectedBuilding.id)}>
                  <DoorOpen aria-hidden />
                  Open & Enter
                </Button>
              )}
              {selectedGame && (
                <ButtonLink size="sm" to={`/games/${selectedGame.slug}${playerId ? `?player=${playerId}` : ''}`} variant="outline">
                  Play {selectedGame.title}
                </ButtonLink>
              )}
            </div>
          </div>

          {mode === 'interior' && interiorPayload && interior && (
            <div className="space-y-3 border-t border-border pt-3" aria-label="Interior inspector">
              <div className="flex items-center justify-between gap-2">
                <h3 className="type-caption font-semibold uppercase tracking-wide text-muted-foreground">Interior & BDDL</h3>
                <TagLozenge
                  name={interiorPayload.contents_known ? 'Contents known' : 'Contents unknown'}
                  slot={interiorPayload.contents_known ? 1 : 3}
                />
              </div>
              <p className="text-xs text-muted-foreground">{interiorPayload.notes}</p>
              {!interiorPayload.contents_known && (
                <p className="rounded-surface border border-border bg-background p-2 text-xs text-muted-foreground">
                  This building shell has not been populated yet (distinct from a known empty room).
                </p>
              )}

              {interiorPayload.fixtures.map(f => {
                const joint = f.joint
                if (!joint) return null
                const openVal = interior.openness[f.id]!
                const ev = evaluateContainerState(interiorPayload, f, openVal)
                return (
                  <div key={f.id} className="space-y-2 rounded-surface border border-border bg-background p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{f.name}</span>
                      <TagLozenge
                        name={ev.status === 'populated' ? `${ev.itemsInside.length} items` : ev.status}
                        slot={ev.status === 'populated' ? 1 : 0}
                      />
                    </div>
                    <Slider
                      aria-label={`How far the ${f.name} drawer is open`}
                      hideValue
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(ev.openness * 100)}
                      onChange={v => handleDrawerChange(f.id, v / 100)}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="whitespace-nowrap">
                        {Math.round(ev.openness * 100)}% · {ev.travelM.toFixed(2)} m / {joint.upper_limit.toFixed(2)} m
                      </span>
                      <Button size="sm" variant="outline" onClick={() => handleDrawerChange(f.id, ev.isOpen ? 0 : 1)}>
                        {ev.isOpen ? 'Close drawer' : 'Open drawer'}
                      </Button>
                    </div>
                    {ev.bddlPredicates.length > 0 && (
                      <ul className="space-y-1 break-all font-mono text-xs text-muted-foreground">
                        {ev.bddlPredicates.map(pred => (
                          <li key={pred}>{pred}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}

              {interiorPayload.items.filter(i => i.relation === 'ontop').length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-muted-foreground">Surface items</h4>
                  <ul className="space-y-1 break-all font-mono text-xs text-muted-foreground">
                    {interiorPayload.items
                      .filter(i => i.relation === 'ontop')
                      .map(i => (
                        <li key={i.instance_id}>
                          (ontop {i.instance_id} {i.parent_instance_id ?? i.room_id})
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      )}
    </GamePage>
  )
}
