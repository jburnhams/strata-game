import { useState } from 'react'
import { Button } from 'strata-react'
import { HoldButton } from '../screens/HoldButton'

type LevelChoiceProps = {
  level: number
  /** How many there are. */
  levels: number
  onChoose: (level: number) => void
}

/** Which level this is, and, when it is held, an easier or a harder one: for any game whose runs have levels. */
export function LevelChoice({ level, levels, onChoose }: LevelChoiceProps) {
  const [open, setOpen] = useState(false)
  const choose = (to: number) => {
    setOpen(false)
    onChoose(to)
  }
  return (
    <>
      <HoldButton onHold={() => setOpen(!open)}>{`Level ${level}`}</HoldButton>
      {open && (
        <>
          <Button size="sm" variant="outline" disabled={level <= 1} onClick={() => choose(level - 1)}>
            Easier
          </Button>
          <Button size="sm" variant="outline" disabled={level >= levels} onClick={() => choose(level + 1)}>
            Harder
          </Button>
        </>
      )}
    </>
  )
}
