// What a game played in chapters says when the server lets it down.
import { Button } from 'strata-react'
import { Notice } from '../screens/Notice'

type PlayNoticesProps = {
  play: { failed: unknown; retry: () => void; refused: unknown; unsaved?: (() => void) | null | false }
  /** The levels did not come. */
  shut: string
  /** A level's result was not saved. */
  unsaved: string
  /** Whether there is anywhere to say that surprise levels did not arrive. */
  surprises?: boolean
}

export function PlayNotices({ play, shut, unsaved, surprises = true }: PlayNoticesProps) {
  return (
    <>
      {play.failed ? (
        <Notice text={shut}>
          <Button onClick={play.retry}>Try again</Button>
        </Notice>
      ) : null}
      {play.refused && surprises ? <Notice text="The surprises did not arrive. Try again." /> : null}
      {play.unsaved ? (
        <Notice text={unsaved}>
          <Button variant="outline" onClick={play.unsaved}>
            Save it again
          </Button>
        </Notice>
      ) : null}
    </>
  )
}
