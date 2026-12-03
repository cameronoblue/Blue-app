import { loadTagImage } from './render'

export async function canvasBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The image could not be created.')), type))
}
export async function prepareTagDesign(file: File): Promise<{ bytes: ArrayBuffer, name: string, ratio: number }> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Choose a design file under 25 MB.')
  let canvas: HTMLCanvasElement | null = null
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist')
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    const task = pdfjs.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true, stopAtErrors: true, maxImageSize: 16000000 })
    try {
      const pdf = await task.promise, page = await pdf.getPage(1), natural = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(3, 4096 / Math.max(natural.width, natural.height)) })
      canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
    } finally { await task.destroy() }
  } else {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Upload a PNG, JPG, WebP, or PDF design.')
    const url = URL.createObjectURL(file)
    try {
      const image = await loadTagImage(url), scale = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight))
      canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    } finally { URL.revokeObjectURL(url) }
  }
  if (!canvas) throw new Error('Could not read this design. Try exporting it as a PNG.')
  let blob = await canvasBlob(canvas)
  if (blob.size > 8 * 1024 * 1024) {
    const smaller = document.createElement('canvas'); const scale = Math.min(1, 2048 / Math.max(canvas.width, canvas.height)); smaller.width = Math.max(1, Math.round(canvas.width * scale)); smaller.height = Math.max(1, Math.round(canvas.height * scale)); smaller.getContext('2d')!.drawImage(canvas, 0, 0, smaller.width, smaller.height); blob = await canvasBlob(smaller)
  }
  if (blob.size > 8 * 1024 * 1024) throw new Error('This design is too large after conversion. Export a smaller image and try again.')
  return { bytes: await blob.arrayBuffer(), name: `${file.name.replace(/\.[^.]+$/, '').slice(0, 110)}${/\.pdf$/i.test(file.name) ? ' (page 1)' : ''}.png`, ratio: canvas.height / canvas.width }
}
export function downloadTagBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000)
}
