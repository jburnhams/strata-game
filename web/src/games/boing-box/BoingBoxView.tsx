import { twoD } from '@ignifx/2d'
import { audio } from '@ignifx/audio'
import type { App } from '@ignifx/core'
import { input } from '@ignifx/input'
import { particles } from '@ignifx/particles'
import { particles2D } from '@ignifx/particles-2d'
import { physics2d } from '@ignifx/physics-2d'
import { RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, format, IconButton, ToggleGroup } from 'strata-react'
import { createEtchFetch, etchAssets, HoldToConfirmButton, IgnifxStage } from 'strata-react/game'
import { etchBaseUrl, etchPictureUrl, taxonomyBaseUrl } from '../../api'
import type { GameComponentProps, RunResult } from '../registry'
import { loadWorldCatalog, type WorldConcept } from '../world'
import { MODE_LIST, MODES, type ModeId } from './modes'
import { PACK_LIST, PACKS, type PackId, resolvePackWithWorld } from './packs'
import { type BoingBoxController, type BoingBoxSnapshot, createBoingBoxGame } from './simulation'
import type { PackDef } from './packs'

export type BindBoingBoxOptions = {
  mode: ModeId
  pack: PackId
  packOverride?: PackDef
  onChange: (snapshot: BoingBoxSnapshot) => void
  onFinishRun?: (run: RunResult) => void
  setController: (controller: BoingBoxController | null) => void
}

/** Wires a BoingBox simulation onto an ignifx app and returns its unmount cleanup. */
export function bindBoingBoxStage(app: App, opts: BindBoingBoxOptions): () => void {
  const activeMode = MODES[opts.mode]
  const controller = createBoingBoxGame(app, {
    mode: opts.mode,
    pack: opts.pack,
    packOverride: opts.packOverride,
    onChange: opts.onChange,
    onGameOver: snap => {
      if (activeMode.leaderboard && opts.onFinishRun) {
        opts.onFinishRun({
          mode: snap.mode,
          pack: snap.pack,
          score: snap.score,
          highestTier: snap.highestTier,
          durationS: controller.elapsedSeconds,
        })
      }
    },
  })
  opts.setController(controller)
  return () => {
    controller.dispose()
    opts.setController(null)
  }
}

export function BoingBoxView({
  initialMode = 'little',
  initialPack = 'animals',
  defaultLook,
  storage,
  onExit,
  onFinishRun,
  webgpuAvailable,
}: GameComponentProps) {
  const [mode, setMode] = useState<ModeId>((Object.hasOwn(MODES, initialMode) ? initialMode : 'little') as ModeId)
  const [pack, setPack] = useState<PackId>((Object.hasOwn(PACKS, initialPack) ? initialPack : 'animals') as PackId)
  const [muted, setMuted] = useState(false)
  const [snapshot, setSnapshot] = useState<BoingBoxSnapshot | null>(null)
  const [showGrownUp, setShowGrownUp] = useState(false)
  const [worldCatalog, setWorldCatalog] = useState<readonly WorldConcept[]>([])
  const controllerRef = useRef<BoingBoxController | null>(null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  useEffect(() => {
    let active = true
    void loadWorldCatalog(taxonomyBaseUrl()).then(items => {
      if (active) setWorldCatalog(items)
    })
    return () => {
      active = false
    }
  }, [])

  const activeMode = MODES[mode]
  const activePack = useMemo(() => resolvePackWithWorld(PACKS[pack], worldCatalog), [pack, worldCatalog])
  const activeSnapshot = snapshot && snapshot.mode === mode && snapshot.pack === pack ? snapshot : null
  const extensions = useMemo(
    () => [
      twoD({ pixelsPerUnit: 128 }),
      physics2d(),
      particles(),
      particles2D(),
      audio(),
      input(),
      etchAssets({ baseUrl: etchBaseUrl(), defaultLook, isMuted: () => mutedRef.current }),
    ],
    [activeMode.gravity, defaultLook],
  )
  const etchFetch = useMemo(() => createEtchFetch({ baseUrl: etchBaseUrl() }), [])

  const currentTier = activePack.tiers[activeSnapshot?.currentTier ?? 0]!
  const nextTier = activePack.tiers[activeSnapshot?.nextTier ?? 0]!

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr_auto] gap-3 bg-background p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
          <div>
            <h1 className="type-heading">BoingBox</h1>
            <p className="type-caption text-muted-foreground">
              {activeMode.title} · {activePack.title}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-surface border border-border bg-card px-3 py-1.5">
            <img
              src={etchPictureUrl(currentTier.id, 64, defaultLook)}
              alt={currentTier.name}
              width={28}
              height={28}
              className="size-7 object-contain"
            />
            <span className="type-caption text-muted-foreground">Next</span>
            <img
              src={etchPictureUrl(nextTier.id, 64, defaultLook)}
              alt={nextTier.name}
              width={24}
              height={24}
              className="size-6 object-contain"
            />
          </div>
          <div className="rounded-surface border border-border bg-card px-3 py-1.5 text-right tabular-nums">
            <span className="block type-caption text-muted-foreground">Score</span>
            <span className="type-label">{format.integer(activeSnapshot?.score ?? 0)}</span>
          </div>
          <IconButton label={muted ? 'Turn sound on' : 'Mute sound'} icon={muted ? VolumeX : Volume2} onClick={() => setMuted(m => !m)} />
          <Button size="sm" variant="outline" onClick={() => setShowGrownUp(v => !v)}>
            Grown-ups
          </Button>
        </div>
      </header>

      <div
        className="relative min-h-96"
        onPointerMove={e => {
          const controller = controllerRef.current
          if (!controller) return
          const rect = e.currentTarget.getBoundingClientRect()
          controller.aimAt(controller.pointerToWorldX(e.clientX - rect.left, rect.width, rect.height))
        }}
        onPointerDown={e => {
          if (e.target instanceof HTMLButtonElement) return
          const rect = e.currentTarget.getBoundingClientRect()
          const controller = controllerRef.current
          if (!controller) return
          if (!controller.tapAt(e.clientX - rect.left, e.clientY - rect.top)) {
            controller.aimAt(controller.pointerToWorldX(e.clientX - rect.left, rect.width, rect.height))
            controller.drop()
          }
        }}
      >
        <IgnifxStage
          key={`${mode}-${pack}`}
          label="BoingBox"
          extensions={extensions}
          settings={{ physics2d: { gravity: { x: 0, y: activeMode.gravity } } }}
          storage={storage}
          fetch={etchFetch}
          muted={muted}
          webgpuAvailable={webgpuAvailable}
          className="h-full min-h-96"
          setup={app =>
            bindBoingBoxStage(app, {
              mode,
              pack,
              packOverride: activePack,
              onChange: setSnapshot,
              onFinishRun,
              setController: c => {
                controllerRef.current = c
              },
            })
          }
          overlay={
            activeSnapshot?.gameOver ? (
              <div className="pointer-events-auto grid size-full place-items-center bg-background/80 p-6">
                <div className="grid justify-items-center gap-3 rounded-overlay border border-border bg-card p-6 text-center">
                  <h2 className="type-title">Nice playing!</h2>
                  <p className="type-body text-muted-foreground">Score: {format.integer(activeSnapshot.score)}</p>
                  <Button variant="default" onClick={() => controllerRef.current?.reset()}>
                    <RotateCcw aria-hidden />
                    Play again
                  </Button>
                </div>
              </div>
            ) : undefined
          }
        />
      </div>

      <footer className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" aria-label="Evolution order">
            {activePack.tiers.slice(0, activeMode.maxTiers).map((tier, index) => (
              <button
                key={tier.id}
                type="button"
                aria-label={activeMode.freePick ? `Pick ${tier.name}` : tier.name}
                disabled={!activeMode.freePick}
                onClick={() => controllerRef.current?.setChosenTier(index)}
                className="rounded-surface border border-border bg-card p-1 disabled:cursor-default"
              >
                <img
                  src={etchPictureUrl(tier.id, 64, defaultLook)}
                  alt={tier.name}
                  width={28}
                  height={28}
                  className="size-7 object-contain"
                />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.shakeBox()}>
              <Sparkles aria-hidden />
              Bounce box
            </Button>
            <Button size="sm" variant="outline" onClick={() => controllerRef.current?.reset()}>
              <RotateCcw aria-hidden />
              Start over
            </Button>
          </div>
        </div>
        {showGrownUp && (
          <section aria-label="Grown-up controls" className="grid gap-3 rounded-surface border border-border bg-card p-4 sm:grid-cols-2">
            <ToggleGroup
              label="Mode"
              value={mode}
              onChange={v => {
                setSnapshot(null)
                setMode(v as ModeId)
              }}
              options={MODE_LIST.map(m => ({ value: m.id, label: m.title }))}
              className="justify-self-start"
            />
            <ToggleGroup
              label="Pack"
              value={pack}
              onChange={v => {
                setSnapshot(null)
                setPack(v as PackId)
              }}
              options={PACK_LIST.map(p => ({ value: p.id, label: p.title }))}
              className="justify-self-start"
            />
          </section>
        )}
      </footer>
    </div>
  )
}
