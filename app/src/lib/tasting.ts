// Fiche de dégustation : roue des arômes (familles → arômes) et structure en bouche.
import type { Structure, WineColor } from './cellar'

export const AROMA_FAMILIES: { name: string; emoji: string; aromas: string[] }[] = [
  { name: 'Fruits rouges', emoji: '🍓', aromas: ['fraise', 'framboise', 'cerise', 'groseille', 'canneberge'] },
  { name: 'Fruits noirs', emoji: '🫐', aromas: ['cassis', 'mûre', 'myrtille', 'prune', 'olive noire'] },
  { name: 'Agrumes', emoji: '🍋', aromas: ['citron', 'pamplemousse', 'orange', 'zeste', 'bergamote'] },
  { name: 'Fruits blancs et jaunes', emoji: '🍐', aromas: ['pomme', 'poire', 'pêche', 'abricot', 'coing'] },
  { name: 'Fruits exotiques', emoji: '🍍', aromas: ['ananas', 'mangue', 'fruit de la passion', 'litchi', 'banane'] },
  { name: 'Fruits secs et confits', emoji: '🌰', aromas: ['amande', 'noisette', 'noix', 'figue', 'fruits confits'] },
  { name: 'Floral', emoji: '🌸', aromas: ['rose', 'violette', 'acacia', 'tilleul', 'fleur blanche', 'pivoine'] },
  { name: 'Végétal', emoji: '🌿', aromas: ['herbe coupée', 'poivron', 'buis', 'menthe', 'eucalyptus', 'garrigue'] },
  { name: 'Épices', emoji: '🌶️', aromas: ['poivre', 'réglisse', 'cannelle', 'girofle', 'muscade'] },
  { name: 'Boisé et torréfié', emoji: '🪵', aromas: ['vanille', 'chêne', 'fumé', 'toast', 'café', 'cacao'] },
  { name: 'Pâtisserie et lacté', emoji: '🥐', aromas: ['beurre', 'brioche', 'miel', 'caramel', 'pain grillé'] },
  { name: 'Minéral', emoji: '🪨', aromas: ['silex', 'pierre à fusil', 'craie', 'iodé', 'graphite', 'pétrole'] },
  { name: 'Sous-bois et animal', emoji: '🍄', aromas: ['champignon', 'sous-bois', 'truffe', 'cuir', 'tabac', 'gibier'] },
]

const FAMILY_OF = new Map(AROMA_FAMILIES.flatMap((f) => f.aromas.map((a) => [a, f] as const)))
export const familyOf = (aroma: string) => FAMILY_OF.get(aroma)

export const STRUCTURE: { key: keyof Structure; label: string; low: string; high: string; for?: WineColor[] }[] = [
  { key: 'acidite', label: 'Acidité', low: 'souple', high: 'vive' },
  { key: 'tanins', label: 'Tanins', low: 'soyeux', high: 'serrés', for: ['rouge'] },
  { key: 'sucre', label: 'Sucre', low: 'sec', high: 'liquoreux', for: ['blanc', 'doux', 'bulles', 'rosé'] },
  { key: 'corps', label: 'Corps', low: 'léger', high: 'puissant' },
  { key: 'longueur', label: 'Longueur', low: 'courte', high: 'interminable' },
]

/** Phrase courte pour le journal : « vive · tanins serrés · longueur 4/5 ». */
export function structureText(s: Structure | null) {
  if (!s) return ''
  return STRUCTURE.filter((c) => s[c.key]).map((c) => {
    const v = s[c.key]!
    return v <= 2 ? `${c.label.toLowerCase()} ${c.low}` : v >= 4 ? `${c.label.toLowerCase()} ${c.high}` : `${c.label.toLowerCase()} ${c.key === 'tanins' ? 'moyens' : c.key === 'acidite' || c.key === 'longueur' ? 'moyenne' : 'moyen'}`
  }).join(' · ')
}
