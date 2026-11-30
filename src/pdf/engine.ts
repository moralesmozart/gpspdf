import { zipSync } from 'fflate'
import { PDFDocument, degrees } from 'pdf-lib'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export type DocPage = {
  id: string
  label: string
  rotation: number
  kind: 'pdf' | 'image'
  bytes: Uint8Array
  pageNumber: number
  mime: string
  thumb: string
}

const IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function pagesFromFile(file: File): Promise<DocPage[]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length < 5) throw new Error('empty')
  if (isPdf(file, bytes)) return pdfPages(file.name, bytes)
  if (IMAGE.has(file.type) || /\.(jpe?g|png|webp|gif)$/i.test(file.name)) {
    const thumb = await imageThumb(bytes, file.type || 'image/jpeg', 0)
    return [{ id: crypto.randomUUID(), label: file.name, rotation: 0, kind: 'image', bytes, pageNumber: 1, mime: file.type || 'image/jpeg', thumb }]
  }
  throw new Error('type')
}

export async function redrawThumb(page: DocPage): Promise<string> {
  if (page.kind === 'image') return imageThumb(page.bytes, page.mime, page.rotation)
  return pdfThumb(page.bytes, page.pageNumber, page.rotation)
}

export async function buildPdf(pages: DocPage[]): Promise<Uint8Array> {
  try {
    return await assemble(pages, true)
  } catch (error) {
    console.error(error)
    return assemble(pages, false)
  }
}

async function assemble(pages: DocPage[], copyPdf: boolean): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const loaded = new Map<Uint8Array, PDFDocument>()
  for (const page of pages) {
    if (page.kind === 'pdf' && copyPdf) {
      let src = loaded.get(page.bytes)
      if (!src) {
        src = await PDFDocument.load(page.bytes.slice(), { ignoreEncryption: true })
        loaded.set(page.bytes, src)
      }
      const [copied] = await out.copyPages(src, [page.pageNumber - 1])
      copied.setRotation(degrees(quarter(copied.getRotation().angle + page.rotation)))
      out.addPage(copied)
      continue
    }
    if (page.kind === 'pdf') {
      await appendRenderedPage(out, page)
      continue
    }
    const upright = await uprightJpeg(page.bytes, page.mime, page.rotation, 2400)
    const jpg = await out.embedJpg(upright.bytes)
    const fitted = fitPage(upright.width, upright.height)
    const sheet = out.addPage([fitted.w, fitted.h])
    sheet.drawImage(jpg, { x: 0, y: 0, width: fitted.w, height: fitted.h })
  }
  if (out.getPageCount() === 0) throw new Error('empty')
  return out.save()
}

async function appendRenderedPage(out: PDFDocument, page: DocPage) {
  const pdf = await getDocument({ data: page.bytes.slice() }).promise
  const src = await pdf.getPage(page.pageNumber)
  const rotation = quarter(src.rotate + page.rotation)
  const base = src.getViewport({ scale: 1, rotation })
  const scale = Math.min(2, 1600 / Math.max(base.width, base.height, 1))
  const viewport = src.getViewport({ scale, rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  await src.render({ canvas, viewport }).promise
  const blob = await canvasToBlob(canvas, 0.82)
  const jpeg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()))
  const sheet = out.addPage([base.width, base.height])
  sheet.drawImage(jpeg, { x: 0, y: 0, width: base.width, height: base.height })
}

export async function splitZip(pages: DocPage[], pageName: string): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {}
  for (let index = 0; index < pages.length; index++) {
    const pdf = await buildPdf([pages[index]])
    files[`${pageName}-${String(index + 1).padStart(2, '0')}.pdf`] = pdf
  }
  return zipSync(files)
}

async function pdfPages(label: string, bytes: Uint8Array): Promise<DocPage[]> {
  const pdf = await getDocument({ data: bytes.slice() }).promise
  const pages: DocPage[] = []
  for (let number = 1; number <= pdf.numPages; number++) {
    pages.push({
      id: crypto.randomUUID(),
      label,
      rotation: 0,
      kind: 'pdf',
      bytes,
      pageNumber: number,
      mime: 'application/pdf',
      thumb: await pdfThumb(bytes, number, 0),
    })
  }
  return pages
}

async function pdfThumb(bytes: Uint8Array, pageNumber: number, extra: number) {
  const pdf = await getDocument({ data: bytes.slice() }).promise
  const page = await pdf.getPage(pageNumber)
  const rotation = quarter(page.rotate + extra)
  const base = page.getViewport({ scale: 1, rotation })
  const scale = 220 / Math.max(base.width, base.height)
  const viewport = page.getViewport({ scale, rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  await page.render({ canvas, viewport }).promise
  return canvas.toDataURL('image/jpeg', 0.72)
}

async function imageThumb(bytes: Uint8Array, mime: string, rotation: number) {
  const upright = await uprightJpeg(bytes, mime, rotation, 220)
  return blobToDataUrl(new Blob([bufferOf(upright.bytes)], { type: 'image/jpeg' }))
}

async function uprightJpeg(bytes: Uint8Array, mime: string, rotation: number, maxEdge?: number) {
  const bitmap = await createImageBitmap(new Blob([bufferOf(bytes)], { type: mime }))
  const turn = quarter(rotation)
  const swap = turn === 90 || turn === 270
  let width = swap ? bitmap.height : bitmap.width
  let height = swap ? bitmap.width : bitmap.height
  const limit = maxEdge ? Math.min(1, maxEdge / Math.max(width, height)) : 1
  width = Math.max(1, Math.round(width * limit))
  height = Math.max(1, Math.round(height * limit))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.translate(width / 2, height / 2)
  ctx.rotate((turn * Math.PI) / 180)
  ctx.scale(limit, limit)
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  bitmap.close()
  const blob = await canvasToBlob(canvas, 0.9)
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height }
}

function fitPage(width: number, height: number) {
  const scale = Math.min(595.28 / width, 841.89 / height, 1)
  return { w: width * scale, h: height * scale }
}

function isPdf(file: File, bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.slice(0, 5))
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') || head === '%PDF-'
}

function bufferOf(bytes: Uint8Array) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function quarter(angle: number) {
  return ((Math.round(angle / 90) * 90) % 360 + 360) % 360
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('blob'))), 'image/jpeg', quality)
  })
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('read'))
    reader.readAsDataURL(blob)
  })
}
