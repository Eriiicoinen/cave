// Données fictives pour tester l'affichage en local (npm run dev, puis /?demo). Jamais utilisé en production.
import type { Cellar, Movement, Wine } from './lib/cellar'

const y = new Date().getFullYear()
const base = { household_id: 'demo', country: 'France', abv: 13, price_eur: 18, volume_cl: 75, serving_temp: '16-17 °C', decant_minutes: null, notes: null, label_url: null, created_at: new Date().toISOString(), estimated: ['drink_until'] }
const w = (id: string, o: Partial<Wine>): Wine => ({
  ...base, id, producer: null, cuvee: null, appellation: null, region: null, color: 'rouge', vintage: null, grapes: [], drink_from: null, peak_from: null,
  peak_until: null, drink_until: null, profile: null, pairings: [{ name: 'Gigot d\'agneau', why: 'Tanins souples' }], ...o,
})

const wines: Wine[] = [
  w('w1', { producer: 'Domaine Combier', appellation: 'Crozes-Hermitage', vintage: y - 5, region: 'Rhône', grapes: ['Syrah'], drink_from: y - 2, peak_from: y - 1, peak_until: y + 1, drink_until: y + 3, profile: 'Rouge fruité et poivré' }),
  w('w2', { producer: 'William Fèvre', appellation: 'Chablis', cuvee: 'Champs Royaux', color: 'blanc', vintage: y - 3, region: 'Bourgogne', grapes: ['Chardonnay'], drink_from: y - 2, drink_until: y, profile: 'Blanc sec minéral', serving_temp: '10-12 °C' }),
  w('w3', { producer: 'Château Musar', appellation: 'Bekaa Valley', color: 'rouge', vintage: y - 15, country: 'Liban', region: 'Bekaa', grapes: ['Cabernet sauvignon', 'Cinsault'], drink_from: y - 5, drink_until: y - 1 }),
  w('w4', { producer: 'Bollinger', appellation: 'Champagne', cuvee: 'Spécial Cuvée', color: 'bulles', region: 'Champagne', grapes: ['Pinot noir', 'Chardonnay'], drink_from: y - 1, drink_until: y + 4 }),
  w('w5', { producer: 'Château Guiraud', appellation: 'Sauternes', color: 'doux', vintage: y - 8, region: 'Bordeaux', grapes: ['Sémillon'], drink_from: y + 2, peak_from: y + 6, peak_until: y + 15, drink_until: y + 25 }),
  w('w6', { producer: 'Domaine Tempier', appellation: 'Bandol', color: 'rosé', vintage: y - 1, region: 'Provence', grapes: ['Mourvèdre'] }),
]

const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString()
const mv = (id: string, wine_id: string, daysAgo: number, o: Partial<Movement> = {}): Movement => ({
  id, wine_id, kind: 'out', reason: 'bue', quantity: 1, at: at(daysAgo), week_item_id: null, recipe_id: null, dish: null,
  rating: null, favorite: false, rebuy: false, comment: null, score: null, aromas: [], structure: null, photo_url: null, ...o,
})

export const DEMO: Cellar = {
  racks: [
    { id: 'r1', household_id: 'demo', name: 'Étagère 1', rows: 4, cols: 6, position: 0 },
    { id: 'r2', household_id: 'demo', name: 'Étagère 2', rows: 3, cols: 5, position: 1 },
  ],
  wines,
  bottles: [
    { id: 'b1', wine_id: 'w1', rack_id: 'r1', slot_row: 0, slot_col: 0, added_at: at(30), reserved_for: null },
    { id: 'b2', wine_id: 'w1', rack_id: 'r1', slot_row: 0, slot_col: 1, added_at: at(30), reserved_for: null },
    { id: 'b3', wine_id: 'w2', rack_id: 'r1', slot_row: 1, slot_col: 2, added_at: at(20), reserved_for: null },
    { id: 'b4', wine_id: 'w3', rack_id: 'r1', slot_row: 2, slot_col: 4, added_at: at(200), reserved_for: null },
    { id: 'b5', wine_id: 'w4', rack_id: 'r2', slot_row: 0, slot_col: 0, added_at: at(5), reserved_for: 'Réveillon' },
    { id: 'b6', wine_id: 'w5', rack_id: 'r2', slot_row: 1, slot_col: 3, added_at: at(90), reserved_for: null },
    { id: 'b7', wine_id: 'w6', rack_id: null, slot_row: null, slot_col: null, added_at: at(1), reserved_for: null },
  ],
  movements: [
    mv('m1', 'w1', 2, { dish: 'Gigot d\'agneau' }),
    mv('m2', 'w2', 40, { dish: 'Saumon au four', rating: 5, favorite: true, comment: 'Superbe tension', score: 93, aromas: ['citron', 'silex', 'beurre'], structure: { acidite: 5, corps: 3, longueur: 4 } }),
    mv('m3', 'w4', 300, { rating: 4, rebuy: true }),
    mv('m4', 'w6', 10, { rating: 3 }),
    mv('m11', 'w2', 400, { rating: 4, score: 89, aromas: ['pomme', 'citron'], structure: { acidite: 4, corps: 2, longueur: 3 }, dish: 'Huîtres' }),
    { ...mv('m5', 'w1', 30), kind: 'in', reason: null, quantity: 3 },
    { ...mv('m6', 'w3', 200), kind: 'in', reason: null, quantity: 1 },
    { ...mv('m7', 'w5', 90), kind: 'in', reason: null, quantity: 1 },
    { ...mv('m8', 'w4', 320), kind: 'in', reason: null, quantity: 2 },
    { ...mv('m9', 'w2', 120), kind: 'in', reason: null, quantity: 2 },
    { ...mv('m10', 'w6', 15), kind: 'in', reason: null, quantity: 2 },
  ],
  plans: [{ id: 'p1', day: new Date().toLocaleDateString('en-CA'), meal: 'soir', wine_id: 'w2', week_item_id: null, dish: 'Saumon au four', why: null }],
  wishes: [
    { id: 'x1', name: 'Morgon Côte du Py', color: 'rouge', source: 'ailleurs', why: null, rating: 5, comment: 'Au resto', where_tasted: 'Chez Paul', label_url: null, wine_id: null, done: false, created_at: at(12) },
    { id: 'x2', name: 'Crémant d\'Alsace (×3)', color: 'bulles', source: 'équilibre', why: 'Pour les apéros', rating: null, comment: null, where_tasted: null, label_url: null, wine_id: null, done: false, created_at: at(3), target_price: 12, last_price: 13.5, last_price_at: at(2), last_price_note: '13,50 € chez Nicolas, 14,90 € chez Lavinia', last_price_url: 'https://example.com' },
  ],
  prefs: {
    household_id: 'demo', budget_eur: 600, taste_count: 4, taste_at: at(5), recos_at: at(5),
    taste: {
      portrait: 'Tu aimes les blancs tendus et minéraux, surtout en Bourgogne, et les rouges de Syrah plutôt frais que boisés. Les vins trop sucrés te parlent moins.',
      likes: ['Blancs tendus et minéraux', 'Syrah du Rhône nord', 'Champagnes vineux'], dislikes: ['Rosés légers'], aromas: ['citron', 'silex', 'poivre', 'cassis'],
      radar: { fruit: 3, mineralite: 4.5, boise: 1.5, puissance: 3, acidite: 4, evolution: 2 },
    },
    recos: [
      { name: 'Saint-Joseph blanc', producer: 'Domaine Gonon', color: 'blanc', region: 'Rhône', price_eur: 32, why: 'Ta minéralité préférée avec plus de chair.' },
      { name: 'Savennières', producer: 'Domaine du Closel', color: 'blanc', region: 'Loire', price_eur: 24, why: 'Tendu et salin, comme ton Chablis coup de cœur.' },
    ],
  },
}
