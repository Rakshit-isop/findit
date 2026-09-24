// Browser-side image utilities: decode dimensions, make compact thumbnails and
// small PNG data-URLs sent to analysis. Runs entirely on the device.

export interface DecodedImage {
  width: number
  height: number
}

function decodeWithImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not decode image'))
    }
    img.src = url
  })
}

/** Reads pixel dimensions of an image blob (photos and video poster frames). */
export async function readImageSize(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob)
      const dims = { width: bmp.width, height: bmp.height }
      bmp.close()
      return dims
    } catch {
      // fall through to <img> decoding (handles HEIC on Safari, etc.)
    }
  }
  const img = await decodeWithImage(blob)
  return { width: img.naturalWidth || 0, height: img.naturalHeight || 0 }
}

/**
 * Produces a small JPEG thumbnail (max 640pt on the long side) for storage on
 * the device. The original blob is kept untouched alongside it.
 */
export async function makeThumbnailBlob(blob: Blob, maxSize = 640): Promise<Blob | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(blob)
        const canvas = drawToCanvas(bmp, maxSize)
        bmp.close()
        return canvasToJpeg(canvas)
      } catch {
        // fall back below
      }
    }
    const img = await decodeWithImage(blob)
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvasToJpeg(canvas)
  } catch {
    return null
  }
}

function drawToCanvas(source: ImageBitmap | HTMLImageElement, maxSize: number): HTMLCanvasElement {
  const w = 'naturalWidth' in source ? source.naturalWidth : source.width
  const h = 'naturalHeight' in source ? source.naturalHeight : source.height
  const scale = Math.min(1, maxSize / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.82): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

/**
 * Builds a small PNG data URL (max 240pt) used as the deterministic input for
 * the local detector. Keeping it small keeps hashing fast and cheap.
 */
export async function smallPngDataUrl(blob: Blob, maxSize = 240): Promise<string> {
  let canvas: HTMLCanvasElement
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob)
      canvas = drawToCanvas(bmp, maxSize)
      bmp.close()
    } catch {
      canvas = await imgToCanvas(blob, maxSize)
    }
  } else {
    canvas = await imgToCanvas(blob, maxSize)
  }
  return canvas.toDataURL('image/png')
}

async function imgToCanvas(blob: Blob, maxSize: number): Promise<HTMLCanvasElement> {
  const img = await decodeWithImage(blob)
  return drawToCanvas(img, maxSize)
}