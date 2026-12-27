// What each card is called, on the screen and aloud.
import type { Card } from './rules'

export const CARD_NAMES: Record<Card, string> = {
  up: 'Up',
  right: 'Right',
  down: 'Down',
  left: 'Left',
  forward: 'Forward',
  turn_left: 'Turn left',
  turn_right: 'Turn right',
  jump: 'Jump',
}
