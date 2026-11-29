import { Camera, Heart, Star } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import type { Wine, WineColor } from '../lib/cellar'
import { GARDE, garde } from '../lib/garde'

export function Stars({ value, onChange, size = 28 }: { value: number | null; onChange?: (n: number) => void; size?: number }) {
  return (
    <div className="stars" role={onChange ? 'radiogroup' : undefined} aria-label={`Note ${value ?? 0} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (value ?? 0) >= n
        const icon = <Star size={size} fill={on ? 'currentColor' : 'none'} strokeWidth={1.8} />
        return onChange
          ? <button key={n} type="button" className={`star${on ? ' on' : ''}`} aria-label={`${n} étoile${n > 1 ? 's' : ''}`} onClick={() => onChange(n)}>{icon}</button>
          : <span key={n} className={`star${on ? ' on' : ''}`}>{icon}</span>
      })}
    </div>
  )
}

export function HeartToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`chip heart${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      <Heart size={18} fill={on ? 'currentColor' : 'none'} /> Coup de cœur
    </button>
  )
}

/** Photo d'étiquette, ou bouteille stylisée de la couleur du vin. */
export function WineThumb({ wine, size = 48 }: { wine: Pick<Wine, 'label_url' | 'color'>; size?: number }) {
  if (wine.label_url) return <img className="thumb" src={wine.label_url} alt="" width={size} height={size} loading="lazy" style={{ width: size, height: size }} />
  return <span className={`thumb bottle c-${wine.color}`} style={{ width: size, height: size }} aria-hidden />
}

export function GardePill({ wine }: { wine: Wine }) {
  const k = garde(wine)
  return <span className={`garde g-${k}`}>{GARDE[k].short}</span>
}

export function ColorDot({ color, big }: { color: WineColor; big?: boolean }) {
  return <i className={`dot${big ? ' big' : ''} c-${color}`} aria-hidden />
}

/** Bouton qui ouvre l'appareil photo (ou la galerie) et renvoie le fichier choisi. */
export function CameraButton({ onFile, children, className = 'btn primary big-btn', disabled }: {
  onFile: (f: File) => void; children: ReactNode; className?: string; disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>
        <Camera size={22} /> {children}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
    </>
  )
}

export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: ReactNode }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="chips wrap">
      {options.map((o) => (
        <button key={o.value} type="button" className={`chip${value === o.value ? ' on' : ''}`} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Spinner({ text }: { text: string }) {
  return <div className="spinner-row" role="status"><span className="spinner" aria-hidden /> {text}</div>
}
