import type { View } from './room'

/** A view, how many metres across have to stay in it however narrow the picture is, and the z beyond which it is out of focus. */
export type Framed = View & { readonly across: number; readonly sharpAsFarAs?: number }

/** A view from far enough back to keep all of it in a picture of this shape. */
export function fitted({ from, at, fov, across, sharpAsFarAs }: Framed, shape: number): View {
  const away = at[2] - from[2]
  const seen = 2 * away * Math.tan((fov * Math.PI) / 360) * shape
  const back = Math.max(1, across / seen)
  const eye = [at[0] + (from[0] - at[0]) * back, at[1] + (from[1] - at[1]) * back, at[2] - away * back] as const
  return { from: eye, at, fov, ...(sharpAsFarAs !== undefined && { sharpTo: sharpAsFarAs - eye[2] }) }
}
