// The engine's one doorway. New games import from here and never from `@ignifx/*`, so a piece behind it can move
// from ignifx to our own code without any game changing (tests/unit/engine.test.ts holds the line).
export { type Act, type Acts, createActs } from './acts'
export { type MeshData, packed, readGlb } from './mesh-data'
export { createPlayhead, type Playhead, sequence, type Sequence, type SequenceClip } from './timeline'
export {
  type Block,
  type BlockOptions,
  type BlockScene,
  type BlockSceneOptions,
  type BlockShape,
  type ModelBlock,
  type Scatter,
  type Skin,
  type SurfaceBlock,
  type ScatterOptions,
  type ModelOptions,
  openBlockScene,
  type SunState,
} from './block-scene'
export { type Lens, openLens } from './lens'
export { type Backdrop, type BackdropOptions, createBackdrop } from './backdrop'
export { EngineStage, type EngineStageProps } from './EngineStage'
export { openSounds, type PlaySound, type Sounds, type SoundSource, useSounds } from './sounds'
export {
  type Body3DHandle,
  type BoxContainer3DHandle,
  type CameraPreset3D,
  createPhysics3DExtensions,
  type Drawer3DHandle,
  type DrawerBounds3D,
  havokWasmUrl,
  openPhysicsScene3D,
  type Physics3DExtensionsOptions,
  type PhysicsScene3D,
  type SpawnBody3DOptions,
  type SpawnDrawer3DOptions,
  type SpawnHollowBox3DOptions,
  type Vec3Pos,
} from './physics-3d'
export { PhysicsStage3D, type PhysicsStage3DProps } from './PhysicsStage3D'
export {
  type Board,
  type Finish,
  FINISHES,
  type FinishLight,
  type Lamp,
  type LampOptions,
  type Loose,
  type LooseOptions,
  openRoom,
  type Room,
  type Stage,
  type RoomOptions,
  type View,
} from './room'
export { RoomStage, type RoomStageProps } from './RoomStage'
export { fitted, type Framed } from './fitted'
export { type Spot, SPOT, useSpots } from './spots'
export { openPuffs, type PuffOptions, type Puffs } from './puffs'
export {
  canonicalAxisToEngine,
  canonicalHingeLimitsToEngine,
  canonicalToEnginePos,
  canonicalToZUpPos,
  canonicalYawToEngineDeg,
  createFloatingOrigin,
  engineToCanonicalPos,
  type FloatingOrigin,
  type FloatingOriginShift,
  isPointInsideVolume,
  type UsableVolume,
  type Vec3Tuple,
  zUpToCanonicalPos,
} from './frames'
export { lowSpec } from './quality'
export {
  type ChooseDetailOptions,
  chooseDetailLevel,
  createLodController,
  DEFAULT_LOD_BANDS,
  DETAIL_ORDER,
  type DetailLevel,
  type LodBands,
  type LodController,
  type LodModelOptions,
} from './lod'
export { createScenery, type Scenery, type SceneryHooks } from './scenery'
export {
  intersectRayAabb,
  intersectRayGround,
  openWorldScene,
  type WorldPickHit,
  type WorldPickTarget,
  type WorldScene,
  type WorldSceneOptions,
} from './world-stage'
export { WorldStage, type WorldStageProps } from './WorldStage'
export { type Picture, readPicture } from './picture'
