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
  up_two: 'Big step up',
  right_two: 'Big step right',
  down_two: 'Big step down',
  left_two: 'Big step left',
  loop_2: 'Do it two times',
  loop_3: 'Do it three times',
  loop_4: 'Do it four times',
  until: 'Keep going',
  if_low: 'Look ahead',
}
