import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

type Action = { label: string; run: () => void }
type Toast = { id: number; text: string; actions: Action[] }

const Ctx = createContext<(text: string, actions?: Action[], ms?: number) => void>(() => {})

/** Message en bas d'écran, avec actions (« Annuler », « Noter »…). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string, actions: Action[] = [], ms = 6000) => {
    window.clearTimeout(timer.current)
    setToast({ id: Date.now(), text, actions })
    timer.current = window.setTimeout(() => setToast(null), ms)
  }, [])
  return (
    <Ctx.Provider value={show}>
      {children}
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span className="grow">{toast.text}</span>
          {toast.actions.map((a) => (
            <button key={a.label} className="toast-btn" onClick={() => { setToast(null); a.run() }}>{a.label}</button>
          ))}
        </div>
      )}
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export const useToast = () => useContext(Ctx)
