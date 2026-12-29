// Pixels for a texture the game makes or fetches for itself, rather than one that comes inside a model.

export type Picture = {
  /** Four bytes to a pixel, row by row from the top. */
  readonly data: Uint8Array
  readonly width: number
  readonly height: number
}

/** A picture's file as pixels, exactly as written: a normal map is numbers, not a colour to be corrected. */
export async function readPicture(file: Blob): Promise<Picture> {
  const image = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = new OffscreenCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas to read the picture on.')
  context.drawImage(image, 0, 0)
  image.close()
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
  return { data: new Uint8Array(data.buffer), width, height }
}
