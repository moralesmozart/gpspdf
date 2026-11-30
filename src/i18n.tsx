import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'pt' | 'en' | 'es'

export const copy = {
  pt: {
    title: 'GPS PDF',
    language: 'Idioma',
    headline: 'Junte seus PDFs',
    sub: 'Una, organize e separe páginas. Sem conta, e nada sai deste navegador.',
    choose: 'Escolher arquivos',
    add: 'Adicionar',
    fresh: 'Novo',
    download: 'Baixar PDF',
    split: 'Separar páginas',
    hint: 'Arraste para mudar a ordem. Gire ou apague uma página.',
    rotate: 'Girar',
    remove: 'Apagar',
    select: 'Selecionar página',
    preparing: 'Preparando as páginas…',
    building: 'Montando o PDF…',
    readError: 'Não deu para ler {name}.',
    buildError: 'Não deu para montar o PDF. Tente de novo.',
    pdfName: 'documento.pdf',
    zipName: 'paginas.zip',
    pageName: 'pagina',
  },
  en: {
    title: 'GPS PDF',
    language: 'Language',
    headline: 'Join your PDFs',
    sub: 'Merge, reorder, and split pages. No account, and nothing leaves this browser.',
    choose: 'Choose files',
    add: 'Add',
    fresh: 'New',
    download: 'Download PDF',
    split: 'Split pages',
    hint: 'Drag to change the order. Rotate or delete a page.',
    rotate: 'Rotate',
    remove: 'Delete',
    select: 'Select page',
    preparing: 'Preparing the pages…',
    building: 'Building the PDF…',
    readError: 'Could not read {name}.',
    buildError: 'Could not build the PDF. Try again.',
    pdfName: 'document.pdf',
    zipName: 'pages.zip',
    pageName: 'page',
  },
  es: {
    title: 'GPS PDF',
    language: 'Idioma',
    headline: 'Junta tus PDFs',
    sub: 'Une, ordena y separa páginas. Sin cuenta, y nada sale de este navegador.',
    choose: 'Elegir archivos',
    add: 'Añadir',
    fresh: 'Nuevo',
    download: 'Descargar PDF',
    split: 'Separar páginas',
    hint: 'Arrastra para cambiar el orden. Gira o borra una página.',
    rotate: 'Girar',
    remove: 'Borrar',
    select: 'Seleccionar página',
    preparing: 'Preparando las páginas…',
    building: 'Montando el PDF…',
    readError: 'No se pudo leer {name}.',
    buildError: 'No se pudo montar el PDF. Inténtalo de nuevo.',
    pdfName: 'documento.pdf',
    zipName: 'paginas.zip',
    pageName: 'pagina',
  },
} as const

export type Copy = { [K in keyof (typeof copy)['pt']]: string }

const I18n = createContext<{ lang: Lang; setLang: (lang: Lang) => void; t: Copy } | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readLang())
  const setLang = (next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem('gps-lang', next)
    } catch {
      /* private mode */
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = copy[lang].title
  }, [lang])
  const value = useMemo(() => ({ lang, setLang, t: copy[lang] }), [lang])
  return <I18n.Provider value={value}>{children}</I18n.Provider>
}

export function useI18n() {
  const ctx = useContext(I18n)
  if (!ctx) throw new Error('i18n')
  return ctx
}

export function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''))
}

function readLang(): Lang {
  try {
    const saved = localStorage.getItem('gps-lang')
    if (saved === 'pt' || saved === 'en' || saved === 'es') return saved
  } catch {
    /* private mode */
  }
  return 'pt'
}
