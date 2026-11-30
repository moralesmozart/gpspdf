import { useI18n, type Lang } from '../i18n'

const ORDER: Lang[] = ['pt', 'en', 'es']

export function LangSwitch() {
  const { lang, setLang, t } = useI18n()
  return (
    <div className="flex items-center gap-1 rounded-full bg-areia-100 p-1" role="group" aria-label={t.language}>
      {ORDER.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={lang === id}
          onClick={() => setLang(id)}
          className={`rounded-full px-3 py-1 text-sm font-extrabold ${lang === id ? 'bg-ink text-white' : 'text-ink-soft'}`}
        >
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
