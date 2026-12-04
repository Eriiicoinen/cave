// Où se trouvent les vins : centre de chaque région, et position des principales appellations (commune ou cœur du vignoble).
import type { Wine } from './cellar'
import { regionOf } from './fun'
import { norm } from './match'

export type LatLng = [number, number]

/** Centre approximatif de chaque région viticole (mêmes noms que REGIONS). */
export const REGION_CENTER: Record<string, LatLng> = {
  Alsace: [48.25, 7.35], Beaujolais: [46.12, 4.62], Bordeaux: [44.85, -0.45], Bourgogne: [47.0, 4.8],
  Champagne: [49.05, 4.0], Corse: [42.15, 9.1], Jura: [46.75, 5.7], Languedoc: [43.5, 3.3],
  Lorraine: [48.7, 6.0], Provence: [43.45, 6.1], Roussillon: [42.65, 2.75], Savoie: [45.6, 6.0],
  'Sud-Ouest': [44.0, 0.8], Loire: [47.3, 0.4], Rhône: [44.7, 4.8],
}

/** Appellations (clé normalisée, sans accents ni tirets) → position. La clé la plus longue trouvée dans l'appellation l'emporte. */
const APPELLATIONS: Record<string, LatLng> = {
  // Bourgogne : Chablis, Côte de Nuits, Côte de Beaune, Côte chalonnaise, Mâconnais
  'chablis': [47.81, 3.8], 'irancy': [47.71, 3.66],
  'marsannay': [47.27, 5.0], 'fixin': [47.24, 4.98], 'gevrey chambertin': [47.23, 4.97], 'chambertin': [47.22, 4.96],
  'morey saint denis': [47.2, 4.96], 'clos de la roche': [47.2, 4.96], 'chambolle musigny': [47.18, 4.95], 'musigny': [47.18, 4.95],
  'clos de vougeot': [47.17, 4.96], 'vougeot': [47.17, 4.96], 'vosne romanee': [47.16, 4.95], 'echezeaux': [47.16, 4.96],
  'nuits saint georges': [47.14, 4.95], 'cote de nuits': [47.15, 4.95], 'hautes cotes de nuits': [47.16, 4.88],
  'ladoix': [47.07, 4.89], 'aloxe corton': [47.06, 4.86], 'corton charlemagne': [47.07, 4.86], 'corton': [47.07, 4.87],
  'pernand vergelesses': [47.08, 4.85], 'savigny les beaune': [47.06, 4.82], 'chorey les beaune': [47.05, 4.87],
  'beaune': [47.02, 4.84], 'hautes cotes de beaune': [47.05, 4.75], 'cote de beaune': [47.0, 4.8],
  'pommard': [47.01, 4.8], 'volnay': [46.99, 4.78], 'monthelie': [46.99, 4.76], 'auxey duresses': [46.98, 4.74],
  'saint romain': [46.99, 4.72], 'meursault': [46.98, 4.77], 'puligny montrachet': [46.95, 4.75], 'montrachet': [46.94, 4.74],
  'chassagne montrachet': [46.94, 4.73], 'saint aubin': [46.95, 4.72], 'santenay': [46.91, 4.7], 'maranges': [46.89, 4.67],
  'bouzeron': [46.87, 4.73], 'rully': [46.87, 4.74], 'mercurey': [46.84, 4.72], 'givry': [46.78, 4.74], 'montagny': [46.71, 4.7],
  'cote chalonnaise': [46.8, 4.73], 'macon': [46.31, 4.83], 'vire clesse': [46.43, 4.86], 'saint veran': [46.25, 4.74],
  'pouilly fuisse': [46.28, 4.75], 'pouilly vinzelles': [46.27, 4.78],
  // Beaujolais
  'saint amour': [46.25, 4.7], 'julienas': [46.24, 4.71], 'chenas': [46.21, 4.72], 'moulin a vent': [46.2, 4.73],
  'fleurie': [46.19, 4.7], 'chiroubles': [46.18, 4.66], 'morgon': [46.16, 4.68], 'regnie': [46.13, 4.64],
  'cote de brouilly': [46.11, 4.66], 'brouilly': [46.1, 4.65], 'beaujolais': [46.05, 4.6],
  // Champagne, Alsace, Lorraine
  'champagne': [49.05, 4.0], 'coteaux champenois': [49.05, 4.0], 'reims': [49.25, 4.03], 'epernay': [49.04, 3.95],
  'alsace': [48.17, 7.3], 'cremant d alsace': [48.17, 7.3], 'cotes de toul': [48.68, 5.85], 'moselle': [49.1, 6.15],
  // Jura, Savoie
  'arbois': [46.9, 5.77], 'chateau chalon': [46.75, 5.63], 'l etoile': [46.73, 5.53], 'cotes du jura': [46.75, 5.6],
  'savoie': [45.55, 6.0], 'apremont': [45.5, 5.95], 'chignin': [45.52, 6.02], 'abymes': [45.48, 5.95], 'bugey': [45.9, 5.6],
  // Rhône nord et sud
  'cote rotie': [45.48, 4.79], 'condrieu': [45.46, 4.77], 'chateau grillet': [45.43, 4.76], 'collines rhodaniennes': [45.45, 4.82],
  'saint joseph': [45.2, 4.8], 'hermitage': [45.07, 4.84], 'crozes hermitage': [45.1, 4.87], 'cornas': [44.96, 4.85],
  'saint peray': [44.94, 4.84], 'vinsobres': [44.33, 5.06], 'rasteau': [44.23, 4.99], 'cairanne': [44.23, 4.93],
  'gigondas': [44.16, 5.0], 'vacqueyras': [44.14, 4.98], 'beaumes de venise': [44.12, 5.03],
  'chateauneuf du pape': [44.06, 4.83], 'lirac': [44.03, 4.69], 'tavel': [43.99, 4.7], 'ventoux': [44.1, 5.2],
  'luberon': [43.8, 5.3], 'costieres de nimes': [43.7, 4.4], 'cotes du rhone': [44.3, 4.8],
  // Provence, Corse
  'bandol': [43.14, 5.75], 'cassis': [43.21, 5.54], 'bellet': [43.75, 7.2], 'palette': [43.5, 5.5],
  'porquerolles': [43.0, 6.2], 'cotes de provence': [43.4, 6.3], 'coteaux d aix': [43.6, 5.4], 'baux de provence': [43.75, 4.8],
  'ajaccio': [41.93, 8.74], 'patrimonio': [42.7, 9.36], 'vin de corse': [42.15, 9.3],
  // Languedoc, Roussillon
  'pic saint loup': [43.78, 3.8], 'terrasses du larzac': [43.7, 3.45], 'faugeres': [43.57, 3.18], 'saint chinian': [43.42, 2.95],
  'minervois': [43.3, 2.7], 'corbieres': [43.0, 2.7], 'fitou': [42.89, 2.98], 'limoux': [43.05, 2.22], 'picpoul': [43.4, 3.55],
  'banyuls': [42.48, 3.13], 'collioure': [42.52, 3.08], 'maury': [42.81, 2.6], 'rivesaltes': [42.77, 2.87],
  'cotes catalanes': [42.7, 2.8], 'cotes du roussillon': [42.65, 2.75],
  // Sud-Ouest
  'cahors': [44.45, 1.44], 'madiran': [43.55, -0.06], 'jurancon': [43.28, -0.38], 'gaillac': [43.9, 1.9],
  'bergerac': [44.85, 0.48], 'monbazillac': [44.79, 0.49], 'pecharmant': [44.87, 0.53], 'fronton': [43.84, 1.39],
  'irouleguy': [43.18, -1.32], 'buzet': [44.15, 0.3], 'marcillac': [44.47, 2.47],
  // Bordeaux
  'medoc': [45.3, -0.9], 'haut medoc': [45.1, -0.75], 'saint estephe': [45.26, -0.77], 'pauillac': [45.2, -0.75],
  'saint julien': [45.16, -0.75], 'margaux': [45.04, -0.67], 'listrac': [45.07, -0.79], 'moulis': [45.06, -0.75],
  'pessac leognan': [44.75, -0.6], 'graves': [44.6, -0.45], 'sauternes': [44.53, -0.34], 'barsac': [44.6, -0.32],
  'saint emilion': [44.89, -0.16], 'pomerol': [44.93, -0.2], 'fronsac': [44.92, -0.27], 'cotes de bourg': [45.04, -0.56],
  'blaye': [45.13, -0.66], 'castillon': [44.85, -0.04], 'entre deux mers': [44.75, -0.3],
  // Loire
  'muscadet': [47.15, -1.4], 'savennieres': [47.38, -0.66], 'anjou': [47.35, -0.6], 'coteaux du layon': [47.28, -0.6],
  'saumur champigny': [47.24, -0.05], 'saumur': [47.26, -0.08], 'chinon': [47.17, 0.24], 'bourgueil': [47.28, 0.17],
  'saint nicolas de bourgueil': [47.29, 0.12], 'vouvray': [47.41, 0.8], 'montlouis': [47.39, 0.83], 'touraine': [47.3, 1.0],
  'cheverny': [47.5, 1.46], 'sancerre': [47.33, 2.84], 'pouilly fume': [47.28, 2.95], 'menetou salon': [47.23, 2.49],
  'quincy': [47.13, 2.16], 'reuilly': [47.08, 2.04], 'jasnieres': [47.73, 0.5],
}
const APPELLATION_KEYS = Object.keys(APPELLATIONS).sort((a, b) => b.length - a.length)

/** Petit décalage stable (pour que deux vins sans appellation connue ne se superposent pas exactement). */
function jitter(id: string): LatLng {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  return [((h & 0xff) / 255 - 0.5) * 0.3, (((h >> 8) & 0xff) / 255 - 0.5) * 0.4]
}

export type Place = { key: string; label: string; region: string; at: LatLng; exact: boolean }

/** Où placer un vin français : son appellation si on la connaît, sinon le centre de sa région. null pour un vin étranger. */
export function placeWine(w: Pick<Wine, 'id' | 'appellation' | 'cuvee' | 'producer' | 'region' | 'country'>): Place | null {
  const region = regionOf(w)
  if (!region) return null
  const text = norm(w.appellation ?? '')
  const key = text ? APPELLATION_KEYS.find((k) => ` ${text} `.includes(` ${k} `)) : undefined
  if (key) return { key, label: w.appellation ?? key, region, at: APPELLATIONS[key], exact: true }
  const c = REGION_CENTER[region]
  const [dy, dx] = jitter(w.id)
  return { key: `${region}:${w.appellation ?? w.id}`, label: w.appellation ?? region, region, at: [c[0] + dy, c[1] + dx], exact: false }
}
