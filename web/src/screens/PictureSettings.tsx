// The Picture choices, shared by Settings and the static edition, which has no server and so no other settings.
import { useState } from 'react'
import { Field, NativeSelect } from 'strata-react'
import { choosePicture, HEIGHTS, type PictureChoice, pictureChoice, RATES } from '../engine/picture-choice'

export function PictureSettings() {
  const [choice, setChoice] = useState(pictureChoice)
  const choose = (change: Partial<PictureChoice>) => {
    const next = { ...choice, ...change }
    choosePicture(next)
    setChoice(next)
  }
  return (
    <div className="grid max-w-xl gap-6">
      <Field
        label="Most detail"
        hint="The tallest picture a game draws when it fills the screen. Lower it if a game is slow or goes black."
      >
        <NativeSelect value={choice.height} onChange={e => choose({ height: Number(e.target.value) })}>
          {HEIGHTS.map(height => (
            <option key={height} value={height}>
              {height === 0 ? 'Automatic' : `${height}p`}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Most pictures a second" hint="Fewer is less work for the graphics card.">
        <NativeSelect value={choice.fps} onChange={e => choose({ fps: Number(e.target.value) })}>
          {RATES.map(rate => (
            <option key={rate} value={rate}>
              {rate === 0 ? 'Automatic' : rate}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <p className="type-body-sm text-muted-foreground">Kept in this browser only. A game takes them when it is next opened.</p>
    </div>
  )
}
