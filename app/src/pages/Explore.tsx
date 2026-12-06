import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { STANDALONE } from '../lib/supabase'
import { averagePrice, euros } from '../lib/cellar'
import { badges, REGIONS, regionOf } from '../lib/fun'
import { garde } from '../lib/garde'

export function BackLink() {
  return <Link to="/explorer" className="btn ghost back">‹ Explorer</Link>
}

export default function Explore() {
  const { wines, bottles, movements, wishes, prefs } = useCave()
  const inStock = wines.filter((w) => bottles.some((b) => b.wine_id === w.id))
  const hearts = movements.filter((m) => m.favorite).length
  const drunk = movements.filter((m) => m.kind === 'out' && m.reason === 'bue')
  const tasted = new Set(drunk.map((m) => { const w = wines.find((x) => x.id === m.wine_id); return w ? regionOf(w) : null }).filter(Boolean))
  const earned = badges(movements, wines).filter((b) => b.done).length
  const urgent = inStock.filter((w) => ['passe', 'vite'].includes(garde(w))).length
  const year = new Date().getFullYear()

  const value = averagePrice(bottles, wines)
  const stocked = new Set(inStock.map((w) => regionOf(w)).filter(Boolean))

  const tiles = [
    { to: '/explorer/carte', emoji: '📍', title: 'Carte de la cave', sub: `${bottles.length} bouteille${bottles.length > 1 ? 's' : ''} · ${stocked.size} région${stocked.size > 1 ? 's' : ''} de France` },
    { to: '/explorer/valeur', emoji: '📈', title: 'Valeur de la cave', sub: value ? `≈ ${euros(value.total)} · ${euros(value.avg)} la bouteille` : 'Son évolution dans le temps' },
    { to: '/explorer/gout', emoji: '👅', title: 'Mon profil de goût', sub: prefs?.taste ? prefs.taste.likes.slice(0, 2).join(' · ') : 'Ce que tu aimes, et 5 vins à découvrir' },
    { to: '/explorer/journal', emoji: '❤️', title: 'Coups de cœur & journal', sub: `${hearts} coup${hearts > 1 ? 's' : ''} de cœur · ${drunk.length + wishes.filter((w) => w.source === 'ailleurs').length} dégustations` },
    { to: '/explorer/garde', emoji: '⏳', title: 'Frise de garde', sub: urgent ? `${urgent} vin${urgent > 1 ? 's' : ''} à boire vite` : 'Quand ouvrir chaque bouteille' },
    { to: '/explorer/equilibre', emoji: '⚖️', title: 'Équilibre de la cave', sub: 'Ce que tu as, ce que tu bois, ce qui manque' },
    { to: '/explorer/tour-de-france', emoji: '🗺️', title: 'Tour de France & badges', sub: `${tasted.size}/${REGIONS.length} régions · ${earned} badge${earned > 1 ? 's' : ''}` },
    { to: '/semaine', emoji: '📅', title: 'Vins de la semaine', sub: 'Une bouteille par repas du menu' },
    { to: '/foire', emoji: '🏷️', title: 'Foire aux vins', sub: 'Les bonnes affaires pour ta cave' },
    { to: '/roulette', emoji: '🎲', title: 'Qu\'est-ce qu\'on ouvre ?', sub: 'La roulette de la cave' },
    { to: '/explorer/aveugle', emoji: '🙈', title: 'Dégustation à l\'aveugle', sub: 'Devine la région, le cépage, le millésime' },
    { to: '/occasion', emoji: '🥂', title: 'Repas avec invités', sub: 'Les vins de l\'apéritif au dessert' },
    { to: '/explorer/bilan', emoji: '🎁', title: `Bilan ${year}`, sub: 'Ton année en vins' },
  ]
  return (
    <div className="page">
      <h1>Explorer</h1>
      <div className="tiles">
        {tiles.filter((t) => !STANDALONE || t.to !== '/semaine').map((t) => (
          <Link key={t.to} to={t.to} className="tile">
            <span className="tile-emoji" aria-hidden>{t.emoji}</span>
            <span className="tile-title">{t.title}</span>
            <span className="muted small">{t.sub}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
