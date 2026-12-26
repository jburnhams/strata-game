// Pure 2D SVG puppet theatre stage rendering transparent `strata-etch` SVGs anchored by real `regions`.
import { etchPictureUrl } from '../../api'
import { type PictureMetaSummary, regionPoint } from './assets'
import type { StageActor, StagePose } from './director'
import type { BackdropName } from './vocab'

export type PuppetStageProps = {
  readonly label: string
  readonly pose: StagePose
  readonly metaByName: Readonly<Record<string, PictureMetaSummary>>
  readonly backdrop: BackdropName
  readonly look: string
}

const BOX = 168

function ActorPuppet({
  actor,
  meta,
  attachedMeta,
  look,
}: {
  actor: StageActor
  meta: PictureMetaSummary | undefined
  attachedMeta: PictureMetaSummary | undefined
  look: string
}) {
  const regions = meta?.regions ?? []
  const [fx, fy] = regionPoint(regions, 'feet', [0.5, 0.92], 'bottom')
  const [hx, hy] = regionPoint(regions, 'head', [0.5, 0.16], 'top')
  const [ex, ey] = regionPoint(regions, 'eyes', [0.5, 0.31], 'center')
  const [handX, handY] = regionPoint(regions, 'hand', [0.74, 0.72], 'center')

  const footX = fx * BOX
  const footY = fy * BOX

  return (
    <g
      data-actor={actor.concept}
      transform={`translate(${actor.x} ${actor.y}) rotate(${actor.rotate}) scale(${actor.scale} ${actor.scale * actor.squashY}) translate(${-footX} ${-footY})`}
    >
      {/* Soft grounding shadow on the wooden boards */}
      <ellipse cx={footX} cy={footY - 2} rx={50} ry={10} fill="#261812" opacity={0.25} />
      <image href={etchPictureUrl(actor.concept, 256, look, actor.colour)} width={BOX} height={BOX} preserveAspectRatio="xMidYMax meet" />
      {/* Silly tint wash only when an animal cannot be repainted naturally in Etch */}
      {actor.tint && (
        <ellipse
          cx={BOX / 2}
          cy={BOX * 0.52}
          rx={62}
          ry={68}
          fill={actor.tint === 'red' ? '#e53935' : '#1e88e5'}
          opacity={0.24}
          pointerEvents="none"
        />
      )}

      {/* Attached wearable or silly prop anchored to live Etch regions */}
      {actor.attached &&
        (() => {
          const baseSize = actor.attached.slot === 'hands' ? 98 : actor.attached.slot === 'eyes' ? 54 : 68
          const size = baseSize * (actor.attached.scale ?? 1)
          const [propAX, propAY] = regionPoint(attachedMeta?.regions ?? [], 'anchor', [0.5, 0.88], 'center')
          const ax =
            actor.attached.slot === 'eyes' ? ex * BOX : actor.attached.slot === 'hands' ? handX * BOX + (0.5 - propAX) * size : hx * BOX
          const ay =
            actor.attached.slot === 'eyes'
              ? ey * BOX
              : actor.attached.slot === 'hands'
                ? handY * BOX + (0.5 - propAY) * size
                : hy * BOX - size * 0.34
          return (
            <g transform={`translate(${ax} ${ay}) rotate(${actor.attached.tilt})`}>
              <image
                href={etchPictureUrl(actor.attached.concept, 128, look, actor.attached.colour)}
                x={-size / 2}
                y={-size / 2}
                width={size}
                height={size}
                preserveAspectRatio="xMidYMid meet"
              />
            </g>
          )
        })()}

      {/* Crisp procedural mood overlays anchored on live eye/head regions */}
      {actor.mood === 'sad' && (
        <g pointerEvents="none">
          <path d={`M${ex * BOX - 20} ${ey * BOX + 14} q-5 12 0 18 q5 -6 0 -18z`} fill="#4fc3f7" />
          <path d={`M${ex * BOX + 20} ${ey * BOX + 18} q-4 10 0 15 q4 -5 0 -15z`} fill="#4fc3f7" />
          <path
            d={`M${ex * BOX - 22} ${ey * BOX - 10} l16 -5 M${ex * BOX + 22} ${ey * BOX - 10} l-16 -5`}
            stroke="#2a1d17"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </g>
      )}
      {actor.mood === 'angry' && (
        <g pointerEvents="none">
          <path
            d={`M${ex * BOX - 24} ${ey * BOX - 14} l18 8 M${ex * BOX + 24} ${ey * BOX - 14} l-18 8`}
            stroke="#c62828"
            strokeWidth={5}
            strokeLinecap="round"
          />
          <circle cx={hx * BOX + 48} cy={hy * BOX - 10} r={9} fill="#eceff1" opacity={0.85} />
        </g>
      )}
      {actor.mood === 'happy' && (
        <g pointerEvents="none" fill="#f9c74f">
          <path d={`M${hx * BOX - 48} ${hy * BOX - 16} l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3z`} />
          <path d={`M${hx * BOX + 44} ${hy * BOX - 22} l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z`} />
        </g>
      )}
      {actor.mood === 'sleep' && (
        <text x={hx * BOX + 38} y={hy * BOX - 12} fontSize={22} fontWeight={700} fill="#fff6d6" stroke="#2b1e3b" strokeWidth={1}>
          Zzz
        </text>
      )}
      {actor.mood === 'surprised' && (
        <text x={hx * BOX + 36} y={hy * BOX - 14} fontSize={26} fontWeight={800} fill="#ffca3a" stroke="#2b1e3b" strokeWidth={1}>
          !
        </text>
      )}

      {/* Silly reaction markers */}
      {actor.sillyMark === 'splat' && (
        <path d={`M${hx * BOX - 26} ${hy * BOX + 2} q10 22 20 2 q10 18 22 0 q8 16 14 -2z`} fill="#f48fb1" opacity={0.9} />
      )}
      {actor.sillyMark === 'spark' && (
        <path
          d={`M${hx * BOX + 28} ${hy * BOX - 2} l12 -14 l-4 14 l12 -4 l-14 18`}
          fill="none"
          stroke="#ffd166"
          strokeWidth={4}
          strokeLinejoin="round"
        />
      )}
      {actor.sillyMark === 'clank' && (
        <text x={hx * BOX - 34} y={hy * BOX - 24} fontSize={16} fontWeight={800} fill="#fff3e0" stroke="#6d2a1a" strokeWidth={0.8}>
          CLANK!
        </text>
      )}
      {actor.sillyMark === 'notes' && (
        <text x={hx * BOX + 32} y={hy * BOX - 16} fontSize={24} fill="#ffe066">
          ♪ ♫
        </text>
      )}
      {actor.sillyMark === 'question' && (
        <g transform={`translate(${hx * BOX + 38} ${hy * BOX - 40})`}>
          <circle cx={0} cy={0} r={20} fill="#fffdf7" stroke="#2c2433" strokeWidth={3} />
          <text x={0} y={8} textAnchor="middle" fontSize={24} fontWeight={800} fill="#2c2433">
            ?
          </text>
        </g>
      )}
      {actor.sillyMark === 'stop' && (
        <g transform={`translate(${hx * BOX} ${hy * BOX - 52})`}>
          <rect x={-64} y={-20} width={128} height={34} rx={12} fill="#fffdf7" stroke="#c62828" strokeWidth={3} />
          <text x={0} y={3} textAnchor="middle" fontSize={14} fontWeight={700} fill="#c62828">
            No full stop!
          </text>
        </g>
      )}
    </g>
  )
}

export function PuppetStage({ label, pose, metaByName, backdrop, look }: PuppetStageProps) {
  const curtainW = (1 - pose.curtain) * 400
  const rainDrops = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 53 + Math.floor(pose.shakeX * 4)) % 760) + 20,
    y: (i * 67) % 340,
  }))

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 800 440"
      className="block aspect-[800/440] w-full overflow-hidden rounded-surface border border-border bg-card"
    >
      <defs>
        <linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pose.rain ? '#3b4a66' : '#6588c9'} />
          <stop offset="100%" stopColor={pose.rain ? '#61728e' : '#a9d0eb'} />
        </linearGradient>
        <linearGradient id="st-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c2854f" />
          <stop offset="100%" stopColor="#8c542b" />
        </linearGradient>
      </defs>

      <g transform={`translate(${pose.shakeX} 0)`}>
        {/* Sky / wall backing */}
        <rect x={0} y={0} width={800} height={352} fill="url(#st-sky)" />
        {/* Etch scene backdrop */}
        <image
          href={etchPictureUrl(backdrop, 512, look)}
          x={140}
          y={18}
          width={520}
          height={334}
          preserveAspectRatio="xMidYMax slice"
          opacity={backdrop === 'stage' ? 0.45 : 0.85}
        />

        {/* Wooden stage floor */}
        <rect x={0} y={348} width={800} height={92} fill="url(#st-wood)" />
        <line x1={0} y1={348} x2={800} y2={348} stroke="#693b1a" strokeWidth={5} />
        <line x1={0} y1={386} x2={800} y2={386} stroke="#693b1a" strokeWidth={2} opacity={0.45} />

        {/* Spotlight beam for `!` */}
        {pose.spotlight && <polygon points="310,0 490,0 640,390 160,390" fill="#fff5b8" opacity={0.28} pointerEvents="none" />}

        {/* Props rendered behind actors when seated or riding */}
        {pose.actors.map(actor =>
          actor.prop ? (
            <g
              key={`prop-${actor.key}`}
              data-prop={actor.prop.concept}
              transform={`translate(${actor.prop.x} ${actor.prop.y}) rotate(${actor.prop.rotate}) scale(${actor.prop.scale} ${actor.prop.scale * actor.prop.scaleY})`}
              opacity={actor.prop.opacity}
            >
              <image
                href={etchPictureUrl(actor.prop.concept, 256, look, actor.prop.colour)}
                x={-64}
                y={-120}
                width={128}
                height={128}
                preserveAspectRatio="xMidYMax meet"
              />
              {actor.prop.broken && <path d="M-24 -28 l16 -14 l12 18 l16 -12" stroke="#5d4037" strokeWidth={4} fill="none" />}
            </g>
          ) : null,
        )}

        {/* Puppet actors */}
        {pose.actors.map(actor => (
          <ActorPuppet
            key={actor.key}
            actor={actor}
            meta={metaByName[actor.concept]}
            attachedMeta={actor.attached ? metaByName[actor.attached.concept] : undefined}
            look={look}
          />
        ))}

        {/* Rain overlay when weather or `when it rains` is active */}
        {pose.rain && (
          <g stroke="#d4ecff" strokeWidth={3} strokeLinecap="round" opacity={0.72} pointerEvents="none">
            {rainDrops.map((d, i) => (
              <line key={i} x1={d.x} y1={d.y} x2={d.x - 8} y2={d.y + 22} />
            ))}
          </g>
        )}

        {/* Subtle warm memory veil when tense is past ("Before") */}
        {pose.sepia && <rect x={0} y={0} width={800} height={440} fill="#b08952" opacity={0.22} pointerEvents="none" />}

        {/* Footlights along the apron */}
        {[120, 260, 400, 540, 680].map(x => (
          <g key={x}>
            <ellipse cx={x} cy={418} rx={18} ry={8} fill="#3d2618" />
            <ellipse cx={x} cy={415} rx={12} ry={5} fill="#ffe999" />
          </g>
        ))}
      </g>

      {/* Velvet curtains framing the stage */}
      <rect x={0} y={0} width={curtainW} height={440} fill="#8a1f36" />
      <rect x={800 - curtainW} y={0} width={curtainW} height={440} fill="#8a1f36" />
      <rect x={0} y={0} width={34} height={440} fill="#6b1629" />
      <rect x={766} y={0} width={34} height={440} fill="#6b1629" />
      {/* Top pelmet */}
      <path
        d="M0 0h800v34q-50 20-100 0q-50 20-100 0q-50 20-100 0q-50 20-100 0q-50 20-100 0q-50 20-100 0q-50 20-100 0q-50 20-100 0z"
        fill="#6b1629"
      />
    </svg>
  )
}
