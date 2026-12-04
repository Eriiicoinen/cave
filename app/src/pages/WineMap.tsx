import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCave } from '../App'
import { COLOR_ORDER, wineTitle, type Wine, type WineColor } from '../lib/cellar'
import { placeWine, REGION_CENTER, type LatLng } from '../lib/geo'
import { norm } from '../lib/match'
import { BackLink } from './Explore'

/** En dessous : une bulle par région ; à partir de ce zoom : une bulle par appellation. */
const DETAIL_ZOOM = 7
const FRANCE: L.LatLngBoundsExpression = [[41.3, -4.9], [51.1, 9.6]]

type Group = { key: string; label: string; region: string; at: LatLng; bottles: number; wines: { wine: Wine; n: number }[]; exact: boolean }

/** Zoome sur les appellations d'une région (au moins au niveau détaillé, sans trop s'approcher). */
function zoomToRegion(m: L.Map, region: string, places: Group[], fallback: LatLng) {
  const pts = places.filter((p) => p.region === region).map((p) => p.at)
  if (pts.length < 2) { m.flyTo(pts[0] ?? fallback, DETAIL_ZOOM + 2, { duration: 0.8 }); return }
  const b = L.latLngBounds(pts)
  const z = Math.min(10, Math.max(DETAIL_ZOOM, m.getBoundsZoom(b.pad(0.3))))
  m.flyTo(b.getCenter(), z, { duration: 0.8 })
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Couleur dominante (en nombre de bouteilles) d'un groupe de vins. */
function mainColor(g: Group): WineColor {
  const by = new Map<WineColor, number>()
  for (const { wine, n } of g.wines) by.set(wine.color, (by.get(wine.color) ?? 0) + n)
  return COLOR_ORDER.reduce((best, c) => ((by.get(c) ?? 0) > (by.get(best) ?? 0) ? c : best), COLOR_ORDER[0])
}

function bubble(g: Group, region: boolean) {
  const size = Math.round((region ? 34 : 26) + 7 * Math.sqrt(g.bottles))
  return L.divIcon({
    className: 'map-pin',
    iconSize: [size, size],
    html: `<div class="map-bubble c-${mainColor(g)}${region ? ' region' : ''}" style="width:${size}px;height:${size}px">`
      + `<b>${g.bottles}</b></div><span class="map-label">${esc(g.label)}</span>`,
  })
}

function popupHtml(g: Group) {
  const rows = g.wines
    .sort((a, b) => b.n - a.n || wineTitle(a.wine).localeCompare(wineTitle(b.wine), 'fr'))
    .map(({ wine, n }) => `<li><a href="#/vin/${wine.id}"><i class="dot c-${wine.color}"></i> ${esc(wineTitle(wine))}</a>${n > 1 ? ` <span class="muted">×${n}</span>` : ''}</li>`)
  return `<div class="map-popup"><strong>${esc(g.label)}</strong> <span class="muted">· ${g.bottles} bouteille${g.bottles > 1 ? 's' : ''}</span>`
    + `${g.exact ? '' : '<div class="muted small">Position approximative (centre de la région)</div>'}<ul>${rows.join('')}</ul></div>`
}

const darkTheme = () => {
  const t = document.documentElement.dataset.theme
  return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function WineMap() {
  const { wines, bottles } = useCave()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layers = useRef<{ regions: L.LayerGroup; places: L.LayerGroup } | null>(null)
  const [detail, setDetail] = useState(false)

  // Bouteilles regroupées par région et par appellation
  const { regions, places, abroad, total } = useMemo(() => {
    const count = new Map<string, number>()
    for (const b of bottles) count.set(b.wine_id, (count.get(b.wine_id) ?? 0) + 1)
    const regions = new Map<string, Group>()
    const places = new Map<string, Group>()
    const abroad = new Map<string, number>()
    let total = 0
    for (const wine of wines) {
      const n = count.get(wine.id) ?? 0
      if (!n) continue
      total += n
      const p = placeWine(wine)
      if (!p) {
        const country = wine.country && norm(wine.country) !== 'france' ? wine.country : 'Région inconnue'
        abroad.set(country, (abroad.get(country) ?? 0) + n)
        continue
      }
      const r = regions.get(p.region) ?? { key: p.region, label: p.region, region: p.region, at: REGION_CENTER[p.region], bottles: 0, wines: [], exact: true }
      r.bottles += n
      r.wines.push({ wine, n })
      regions.set(p.region, r)
      const g = places.get(p.key) ?? { key: p.key, label: p.label, region: p.region, at: p.at, bottles: 0, wines: [], exact: p.exact }
      g.bottles += n
      g.wines.push({ wine, n })
      places.set(p.key, g)
    }
    return { regions: [...regions.values()].sort((a, b) => b.bottles - a.bottles), places: [...places.values()], abroad, total }
  }, [wines, bottles])

  // Carte créée une seule fois
  useEffect(() => {
    if (!box.current || map.current) return
    const m = L.map(box.current, { zoomSnap: 1, minZoom: 4, maxZoom: 12, attributionControl: true })
    m.fitBounds(FRANCE)
    // Fond OpenStreetMap ; en thème sombre, il est assombri par un filtre CSS (.wine-map.dark)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    const regionsLayer = L.layerGroup().addTo(m)
    const placesLayer = L.layerGroup()
    layers.current = { regions: regionsLayer, places: placesLayer }
    const sync = () => {
      const d = m.getZoom() >= DETAIL_ZOOM
      setDetail(d)
      if (d) { m.removeLayer(regionsLayer); placesLayer.addTo(m) } else { m.removeLayer(placesLayer); regionsLayer.addTo(m) }
    }
    m.on('zoomend', sync)
    sync()
    map.current = m
    // La carte est dans une page qui vient de s'afficher : on recalcule sa taille une fois posée
    const t = window.setTimeout(() => m.invalidateSize(), 50)
    return () => { window.clearTimeout(t); m.remove(); map.current = null; layers.current = null }
  }, [])

  // Bulles redessinées quand la cave change
  useEffect(() => {
    const m = map.current
    const l = layers.current
    if (!m || !l) return
    l.regions.clearLayers()
    l.places.clearLayers()
    for (const g of regions) {
      L.marker(g.at, { icon: bubble(g, true), title: `${g.label} : ${g.bottles} bouteille(s)` })
        .on('click', () => zoomToRegion(m, g.region, places, g.at))
        .addTo(l.regions)
    }
    for (const g of places) {
      L.marker(g.at, { icon: bubble(g, false), title: `${g.label} : ${g.bottles} bouteille(s)` })
        .bindPopup(popupHtml(g), { maxWidth: 260 })
        .addTo(l.places)
    }
  }, [regions, places])

  const flyTo = (r: Group) => { if (map.current) zoomToRegion(map.current, r.region, places, r.at); box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
  const french = total - [...abroad.values()].reduce((s, n) => s + n, 0)

  return (
    <div className="page">
      <BackLink />
      <h1>Carte de la cave</h1>
      <p className="muted" style={{ margin: 0 }}>
        {french} bouteille{french > 1 ? 's' : ''} en France, dans {regions.length} région{regions.length > 1 ? 's' : ''}
        {abroad.size ? ` · ${total - french} ailleurs` : ''}
      </p>
      <div ref={box} className={`wine-map${darkTheme() ? ' dark' : ''}`} role="application" aria-label="Carte des bouteilles" />
      <p className="muted small" style={{ margin: 0 }}>
        {detail ? 'Une bulle par appellation : touche-la pour voir les vins. Dézoome pour revenir aux régions.' : 'Une bulle par région : touche-la ou zoome pour voir les appellations.'}
      </p>

      {regions.length > 0 && (
        <section className="card stack">
          <h2>Par région</h2>
          <ul className="plain map-regions">
            {regions.map((r) => (
              <li key={r.key}>
                <button className="link-row" onClick={() => flyTo(r)}>
                  <i className={`dot c-${mainColor(r)}`} /> <span className="grow">{r.label}</span>
                  <span className="muted">{r.bottles}</span>
                </button>
              </li>
            ))}
            {[...abroad.entries()].map(([country, n]) => (
              <li key={country}><span className="link-row"><span className="grow">{country}</span><span className="muted">{n}</span></span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
