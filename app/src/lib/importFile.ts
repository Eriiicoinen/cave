// Import d'un export d'une autre app de cave (PLOC, Vivino, CellarTracker, Excel enregistré en CSV…).
// Le fichier est lu ici et découpé en morceaux ; Claude transforme chaque morceau en fiches (action « import »).

/** Lignes par morceau : assez peu pour que les fiches complètes tiennent dans une réponse. */
const ROWS_PER_CHUNK = 25
const CHARS_PER_CHUNK = 12000

/** Texte du fichier, en UTF-8 ou, à défaut, en Windows-1252 (CSV enregistrés par Excel en français). */
export async function readText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (/\.(xlsx|xls|ods|numbers)$/.test(name)) {
    throw new Error('Fichier tableur : ouvre-le dans Excel (ou Numbers) et enregistre-le en CSV, puis importe le CSV.')
  }
  const buf = await file.arrayBuffer()
  const head = new Uint8Array(buf.slice(0, 4))
  if (head[0] === 0x50 && head[1] === 0x4b) throw new Error('Fichier compressé (zip) : décompresse-le d\'abord, ou exporte en CSV.')
  if (head[0] === 0x53 && head[1] === 0x51 && head[2] === 0x4c) throw new Error('Sauvegarde au format base de données : je ne sais pas la lire. Demande un export CSV ou Excel.')
  let text = new TextDecoder('utf-8').decode(buf)
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf)
  return text.replace(/^﻿/, '')
}

/** Coupe un CSV en morceaux de quelques lignes, chacun précédé de la ligne d'en-tête. Un autre texte (JSON…) est coupé par taille. */
export function chunks(text: string): { text: string; label: string }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return lines.length ? [{ text, label: 'fichier' }] : []
  const sep = [';', ',', '\t'].find((s) => lines[0].split(s).length > 2)
  if (!sep) {
    const out: { text: string; label: string }[] = []
    for (let i = 0; i < text.length; i += CHARS_PER_CHUNK) out.push({ text: text.slice(i, i + CHARS_PER_CHUNK), label: `partie ${out.length + 1}` })
    return out
  }
  const [header, ...rows] = lines
  const out: { text: string; label: string }[] = []
  for (let i = 0; i < rows.length; i += ROWS_PER_CHUNK) {
    const part = rows.slice(i, i + ROWS_PER_CHUNK)
    out.push({ text: [header, ...part].join('\n'), label: `lignes ${i + 1} à ${i + part.length}` })
  }
  return out
}
