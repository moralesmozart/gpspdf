import { useRef, useState } from 'react'
import { Download, Plus, RotateCw, Trash2 } from 'lucide-react'
import { LangSwitch } from './components/LangSwitch'
import { Logo } from './components/Logo'
import { fill, useI18n } from './i18n'
import { buildPdf, pagesFromFile, redrawThumb, splitZip, type DocPage } from './pdf/engine'

export default function App() {
  const { t } = useI18n()
  const [pages, setPages] = useState<DocPage[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const dragId = useRef<string | null>(null)

  const chosen = selected.length ? pages.filter((page) => selected.includes(page.id)) : pages

  const addFiles = async (files: File[]) => {
    if (!files.length) return
    setBusy(t.preparing)
    setError('')
    const next: DocPage[] = []
    const failed: string[] = []
    for (const file of files) {
      try {
        next.push(...(await pagesFromFile(file)))
      } catch {
        failed.push(file.name)
      }
    }
    setPages((current) => [...current, ...next])
    if (failed.length) setError(fill(t.readError, { name: failed[0] }))
    setBusy('')
  }

  const rotate = async (page: DocPage) => {
    const rotation = (page.rotation + 90) % 360
    const thumb = await redrawThumb({ ...page, rotation })
    setPages((current) => current.map((item) => (item.id === page.id ? { ...item, rotation, thumb } : item)))
  }

  const remove = (id: string) => {
    setPages((current) => current.filter((page) => page.id !== id))
    setSelected((current) => current.filter((item) => item !== id))
  }

  const move = (from: string, to: string) => {
    if (!from || from === to) return
    setPages((current) => {
      const next = [...current]
      const fromIndex = next.findIndex((page) => page.id === from)
      const toIndex = next.findIndex((page) => page.id === to)
      if (fromIndex < 0 || toIndex < 0) return current
      const [item] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, item)
      return next
    })
  }

  const download = async () => {
    if (!chosen.length) return
    setBusy(t.building)
    setError('')
    try {
      const bytes = await buildPdf(chosen)
      save(new Blob([toBuffer(bytes)], { type: 'application/pdf' }), t.pdfName)
    } catch {
      setError(t.buildError)
    }
    setBusy('')
  }

  const split = async () => {
    if (!chosen.length) return
    setBusy(t.building)
    setError('')
    try {
      const bytes = await splitZip(chosen, t.pageName)
      save(new Blob([toBuffer(bytes)], { type: 'application/zip' }), t.zipName)
    } catch {
      setError(t.buildError)
    }
    setBusy('')
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        if (event.dataTransfer.files?.length) void addFiles([...event.dataTransfer.files])
      }}
    >
      <header className="flex items-center justify-between gap-3 px-5 py-4">
        <Logo />
        <div className="flex items-center gap-2">
          {pages.length > 0 && (
            <>
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost px-3 py-2 text-sm">
                <Plus className="h-4 w-4" /> {t.add}
              </button>
              <button type="button" onClick={() => { setPages([]); setSelected([]) }} className="btn-ghost px-3 py-2 text-sm">
                {t.fresh}
              </button>
              <button type="button" disabled={!!busy} onClick={() => void split()} className="btn-ghost px-3 py-2 text-sm">
                {t.split}
              </button>
              <button type="button" disabled={!!busy} onClick={() => void download()} className="btn-primary px-3 py-2 text-sm">
                <Download className="h-4 w-4" /> {t.download}
              </button>
            </>
          )}
          <LangSwitch />
        </div>
      </header>

      {pages.length === 0 ? (
        <div className="grid flex-1 place-items-center px-4 pb-8">
          <div className={`w-full max-w-xl rounded-4xl border-2 border-dashed px-8 py-16 text-center ${over ? 'border-mata-500 bg-mata-50' : 'border-areia-200 bg-areia-100'}`}>
            <h1 className="font-display text-4xl font-extrabold">{t.headline}</h1>
            <p className="mx-auto mt-2 max-w-md text-base text-ink-soft">{t.sub}</p>
            <button type="button" className="btn-primary mt-6" onClick={() => fileRef.current?.click()}>
              {t.choose}
            </button>
            {busy && <p className="mt-4 text-sm font-extrabold text-ink-soft">{busy}</p>}
            {error && <p className="mt-4 text-sm font-extrabold text-coral-500">{error}</p>}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-6">
          <p className="mx-auto mb-3 max-w-6xl text-sm font-extrabold text-ink-soft">{busy || t.hint}</p>
          {error && <p className="mx-auto mb-3 max-w-6xl text-sm font-extrabold text-coral-500">{error}</p>}
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {pages.map((page, index) => {
              const on = selected.includes(page.id)
              return (
                <article
                  key={page.id}
                  draggable
                  onDragStart={() => { dragId.current = page.id }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    move(dragId.current ?? '', page.id)
                  }}
                  className={`rounded-3xl border-2 bg-white p-2 shadow-card ${on ? 'border-mata-500' : 'border-areia-200'}`}
                >
                  <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-2xl bg-areia-100">
                    <img src={page.thumb} alt="" className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1 px-1">
                    <span className="truncate text-xs font-extrabold text-ink-soft">{index + 1}</span>
                    <span className="flex gap-1">
                      <button type="button" aria-label={t.rotate} onClick={() => void rotate(page)} className="grid h-8 w-8 place-items-center rounded-xl text-ink-soft hover:bg-areia-100">
                        <RotateCw className="h-4 w-4" />
                      </button>
                      <button type="button" aria-pressed={on} aria-label={t.select} onClick={() => setSelected((current) => current.includes(page.id) ? current.filter((id) => id !== page.id) : [...current, page.id])} className={`grid h-8 w-8 place-items-center rounded-xl text-xs font-extrabold ${on ? 'bg-mata-600 text-white' : 'text-ink-soft hover:bg-areia-100'}`}>
                        {on ? '✓' : '○'}
                      </button>
                      <button type="button" aria-label={t.remove} onClick={() => remove(page.id)} className="grid h-8 w-8 place-items-center rounded-xl text-coral-500 hover:bg-coral-100">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        hidden
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
        multiple
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </div>
  )
}

function toBuffer(bytes: Uint8Array) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function save(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}
