// Regras do fundo do mapa sem Leaflet (testáveis). Ver fundoMapa.ts.
export type Fonte = 'detalhe' | 'recente' | 'vigor'
export type Escolha = { fonte: Fonte; data: string | null } // data AAAA-MM-DD; null = mais recente
export type Cena = { data: string; nuvem: number }

export const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

export const S2 = 'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer'
const CHAVE = 'piai-fundo'
const EVENTO = 'piai-fundo'
const DIA = 864e5
/** Janela da busca de cenas recentes (dias). */
export const JANELA_DIAS = 90
/** Nuvem máxima (fração da cena) para entrar em "mais recente". */
export const NUVEM_MAX = 0.2

export const NOMES: Record<Fonte, { titulo: string; nota: string }> = {
  detalhe: { titulo: 'Detalhe', nota: 'Alta resolução (Esri), foto de alguns anos atrás' },
  recente: { titulo: 'Recente', nota: 'Sentinel-2, 10 m, nova a cada ~5 dias' },
  vigor: { titulo: 'Vigor (NDVI)', nota: 'Sentinel-2: verde = mais vigor, amarelo = menos, marrom = solo exposto' },
}

export function lerEscolha(): Escolha {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
    if (e && (e.fonte === 'detalhe' || e.fonte === 'recente' || e.fonte === 'vigor'))
      return { fonte: e.fonte, data: typeof e.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.data) ? e.data : null }
  } catch { /* sem armazenamento: usa o padrão */ }
  return { fonte: 'detalhe', data: null }
}

export function salvarEscolha(e: Escolha) {
  try { localStorage.setItem(CHAVE, JSON.stringify(e)) } catch { /* segue só nesta tela */ }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: e }))
}

const dia0 = (agora = Date.now()) => Math.floor(agora / DIA) * DIA
/** Intervalo de tempo (ms, UTC) da cena: o dia escolhido, ou os últimos JANELA_DIAS dias (muda 1x por dia, bom para o cache). */
export function intervalo(data: string | null, agora = Date.now()): [number, number] {
  if (data) { const ini = Date.parse(data + 'T00:00:00Z'); return [ini, ini + DIA - 1] }
  const fim = dia0(agora) + DIA - 1
  return [fim + 1 - JANELA_DIAS * DIA, fim]
}

const R = 20037508.342789244
/** Endereço de um ladrilho do Sentinel-2 (exportImage em Web Mercator). */
export function urlS2(z: number, x: number, y: number, fonte: Exclude<Fonte, 'detalhe'>, data: string | null, agora = Date.now()) {
  const t = (2 * R) / 2 ** z
  const bbox = [-R + x * t, R - (y + 1) * t, -R + (x + 1) * t, R - y * t].map((n) => n.toFixed(2)).join(',')
  const [ini, fim] = intervalo(data, agora)
  const where = data ? 'category = 1' : `category = 1 AND cloudcover <= ${NUVEM_MAX}`
  const mosaico = { mosaicMethod: 'esriMosaicAttribute', sortField: 'acquisitiondate', sortValue: '2100/01/01', ascending: true, where }
  const regra = { rasterFunction: fonte === 'vigor' ? 'NDVI Colormap' : 'Natural Color' }
  const p = new URLSearchParams({
    bbox, bboxSR: '3857', imageSR: '3857', size: '256,256', format: 'jpgpng', time: `${ini},${fim}`,
    mosaicRule: JSON.stringify(mosaico), renderingRule: JSON.stringify(regra), f: 'image',
  })
  return `${S2}/exportImage?${p}`
}

/** Cenas do Sentinel-2 sobre o ponto nos últimos JANELA_DIAS dias, uma por dia, mais nova primeiro. */
export function cenasPorDia(feicoes: { attributes?: { acquisitiondate?: number; cloudcover?: number } }[]): Cena[] {
  const porDia = new Map<string, number>()
  for (const f of feicoes) {
    const ms = f.attributes?.acquisitiondate
    if (typeof ms !== 'number') continue
    const d = new Date(ms).toISOString().slice(0, 10)
    const n = Number(f.attributes?.cloudcover ?? 1)
    porDia.set(d, Math.min(porDia.get(d) ?? 1, n))
  }
  return [...porDia].map(([data, nuvem]) => ({ data, nuvem })).sort((a, b) => b.data.localeCompare(a.data))
}

