// The engine's one doorway. New games import from here and never from `@ignifx/*`, so a piece behind it can move
// from ignifx to our own code without any game changing (tests/unit/engine.test.ts holds the line).
export { createPlayhead, type Playhead, sequence, type Sequence, type SequenceClip } from './timeline'
export { type Block, type BlockOptions, type BlockScene, type BlockShape, type ModelOptions, openBlockScene } from './block-scene'
export { EngineStage, type EngineStageProps } from './EngineStage'
export { openSounds, type Sounds, useSounds } from './sounds'
