// Fundo dos mapas (imagem de satélite). Só a imagem de fundo muda: talhões, contornos e registros
// ficam por cima, iguais, e nada disso passa por aqui.
//
// - Detalhe: Esri World Imagery (≈0,3–0,5 m), atualizada pela Esri a cada poucos anos.
// - Recente: Sentinel-2 (ESA/Copernicus, 10 m), passa a cada ~5 dias; mostra a cena mais nova com pouca nuvem.
// - Vigor: a mesma cena do Sentinel-2 em NDVI (verde = mais vigor, marrom = solo exposto).
// A escolha vale para todos os mapas do app e fica guardada no aparelho.

import L from 'leaflet'
import { ESRI, NOMES, NUVEM_MAX, S2, intervalo, lerEscolha, salvarEscolha, urlS2, cenasPorDia, type Cena, type Escolha, type Fonte } from './fundo'

export { ESRI } from './fundo'
const ESRI_META = 'https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2026_r02/MapServer'
const DIA = 864e5
const EVENTO = 'piai-fundo'
const dia0 = (agora = Date.now()) => Math.floor(agora / DIA) * DIA

class CamadaS2 extends L.TileLayer {
  private fonte: Exclude<Fonte, 'detalhe'>
  private data: string | null
  constructor(fonte: Exclude<Fonte, 'detalhe'>, data: string | null) {
    // Cor natural do Sentinel-2 vem esbranquiçada (névoa): o realce vai por CSS, sem emendas entre ladrilhos.
    super('', { maxZoom: 19, maxNativeZoom: 16, className: fonte === 'recente' ? 'fundo-s2-realce' : '' })
    this.fonte = fonte
    this.data = data
  }
  getTileUrl(c: L.Coords) { return urlS2(c.z, c.x, c.y, this.fonte, this.data) }
}

export function criarCamada(e: Escolha): L.TileLayer {
  return e.fonte === 'detalhe' ? L.tileLayer(ESRI, { maxZoom: 19 }) : new CamadaS2(e.fonte, e.data)
}

const fmtData = (iso: string) => { const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}` }
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const fmtMes = (aaaammdd: string) => `${MESES[Number(aaaammdd.slice(4, 6)) - 1]}/${aaaammdd.slice(0, 4)}`

const cacheCenas = new Map<string, Promise<Cena[]>>()
export function buscarCenas(lat: number, lng: number): Promise<Cena[]> {
  const k = `${lat.toFixed(2)},${lng.toFixed(2)},${dia0()}`
  if (!cacheCenas.has(k)) {
    const [ini, fim] = intervalo(null)
    const p = new URLSearchParams({
      where: 'category = 1', geometry: `${lng.toFixed(5)},${lat.toFixed(5)}`, geometryType: 'esriGeometryPoint', inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects', time: `${ini},${fim}`, outFields: 'acquisitiondate,cloudcover',
      returnGeometry: 'false', orderByFields: 'acquisitiondate DESC', resultRecordCount: '60', f: 'json',
    })
    cacheCenas.set(k, fetch(`${S2}/query?${p}`).then((r) => r.json()).then((j) => cenasPorDia(j.features ?? []))
      .catch(() => { cacheCenas.delete(k); return [] }))
  }
  return cacheCenas.get(k)!
}

/** Data da foto da Esri no ponto (camada de maior detalhe que cobre o ponto). Ex.: "ago/2023". */
const cacheEsri = new Map<string, Promise<string | null>>()
export function buscarDataEsri(lat: number, lng: number): Promise<string | null> {
  const k = `${lat.toFixed(2)},${lng.toFixed(2)}`
  if (!cacheEsri.has(k)) {
    const p = new URLSearchParams({
      geometry: `${lng.toFixed(5)},${lat.toFixed(5)}`, geometryType: 'esriGeometryPoint', inSR: '4326',
      outFields: 'SRC_DATE,SRC_RES', returnGeometry: 'false', f: 'json',
    })
    // Camadas 3–7 = 15 cm a 2,4 m: a primeira que cobre o ponto é a que aparece de perto.
    const tentar = async (): Promise<string | null> => {
      for (const camada of [3, 4, 5, 6, 7]) {
        const j = await fetch(`${ESRI_META}/${camada}/query?${p}`).then((r) => r.json()).catch(() => null)
        const d = j?.features?.[0]?.attributes?.SRC_DATE
        if (d) return fmtMes(String(d))
      }
      return null
    }
    cacheEsri.set(k, tentar().then((d) => { if (!d) cacheEsri.delete(k); return d }))
  }
  return cacheEsri.get(k)!
}

/**
 * Põe o fundo escolhido no mapa e um botão (canto superior direito) para trocar.
 * Todos os mapas abertos acompanham a troca. Devolve nada: limpa sozinho quando o mapa é removido.
 */
export function fundoMapa(m: L.Map, opc: { botao?: boolean } = {}) {
  let escolha = lerEscolha()
  let camada = criarCamada(escolha).addTo(m)
  camada.bringToBack()

  let botao: HTMLButtonElement | null = null
  let painel: HTMLDivElement | null = null
  let aberto = false
  let vivo = true

  const centro = () => m.getCenter()
  const rotulo = async () => {
    if (!botao) return
    const e = escolha
    const base = NOMES[e.fonte].titulo
    botao.textContent = e.data ? `${base} · ${fmtData(e.data)}` : base
    const c = centro()
    const extra = e.fonte === 'detalhe'
      ? await buscarDataEsri(c.lat, c.lng)
      : e.data ? null : await buscarCenas(c.lat, c.lng).then((cs) => cs.find((x) => x.nuvem <= NUVEM_MAX)?.data ?? null).then((d) => d && fmtData(d))
    if (vivo && botao && extra && escolha === e) botao.textContent = `${base} · ${extra}`
  }

  const montarPainel = async () => {
    if (!painel) return
    const e = escolha
    const c = centro()
    painel.replaceChildren()
    const titulo = document.createElement('b')
    titulo.textContent = 'Imagem do mapa'
    painel.append(titulo)
    for (const f of ['detalhe', 'recente', 'vigor'] as Fonte[]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'fundo-opcao' + (e.fonte === f ? ' ativa' : '')
      b.setAttribute('aria-pressed', String(e.fonte === f))
      const t = document.createElement('span'); t.textContent = NOMES[f].titulo
      const n = document.createElement('small'); n.textContent = NOMES[f].nota
      b.append(t, n)
      b.onclick = () => salvarEscolha({ fonte: f, data: f === 'detalhe' ? null : e.data })
      painel.append(b)
    }
    if (e.fonte === 'detalhe') {
      const d = document.createElement('small'); d.className = 'fundo-data'
      d.textContent = 'Buscando a data da foto…'
      painel.append(d)
      const mes = await buscarDataEsri(c.lat, c.lng)
      if (vivo && escolha === e) d.textContent = mes ? `Foto deste ponto: ${mes}. Área limpa depois disso não aparece: use Recente.` : 'Data da foto indisponível sem sinal.'
    } else {
      const rot = document.createElement('label'); rot.className = 'fundo-data'
      rot.textContent = 'Data da imagem'
      const sel = document.createElement('select')
      const mais = document.createElement('option'); mais.value = ''; mais.textContent = 'Mais recente com pouca nuvem'
      sel.append(mais)
      sel.value = ''
      sel.disabled = true
      rot.append(sel)
      painel.append(rot)
      const cenas = await buscarCenas(c.lat, c.lng)
      if (!vivo || escolha !== e) return
      for (const cena of cenas) {
        const o = document.createElement('option')
        o.value = cena.data
        o.textContent = `${fmtData(cena.data)} · ${Math.round(cena.nuvem * 100)}% nuvem`
        sel.append(o)
      }
      if (e.data && !cenas.some((x) => x.data === e.data)) {
        const o = document.createElement('option'); o.value = e.data; o.textContent = fmtData(e.data); sel.append(o)
      }
      sel.value = e.data ?? ''
      sel.disabled = false
      sel.onchange = () => salvarEscolha({ fonte: e.fonte, data: sel.value || null })
      if (!cenas.length) { const s = document.createElement('small'); s.textContent = 'Lista de datas indisponível sem sinal.'; painel.append(s) }
    }
    const fonte = document.createElement('small'); fonte.className = 'fundo-credito'
    fonte.textContent = 'Talhões e registros não mudam; só a imagem de fundo. Imagens: Esri, Vantor; Sentinel-2: Copernicus/ESA via Esri.'
    painel.append(fonte)
  }

  if (opc.botao !== false) {
    const Controle = L.Control.extend({
      onAdd() {
        const caixa = L.DomUtil.create('div', 'fundo-mapa')
        L.DomEvent.disableClickPropagation(caixa)
        L.DomEvent.disableScrollPropagation(caixa)
        botao = L.DomUtil.create('button', 'fundo-botao', caixa) as HTMLButtonElement
        painel = L.DomUtil.create('div', 'fundo-painel', caixa) as HTMLDivElement
        painel.hidden = true
        botao.type = 'button'
        botao.title = 'Trocar a imagem de satélite'
        botao.setAttribute('aria-expanded', 'false')
        botao.onclick = () => {
          aberto = !aberto
          painel!.hidden = !aberto
          botao!.setAttribute('aria-expanded', String(aberto))
          if (aberto) montarPainel()
        }
        return caixa
      },
    })
    new Controle({ position: 'topright' }).addTo(m)
    rotulo()
  }

  const trocar = (ev: Event) => {
    const e = (ev as CustomEvent<Escolha>).detail ?? lerEscolha()
    if (e.fonte === escolha.fonte && e.data === escolha.data) return
    escolha = e
    m.removeLayer(camada)
    camada = criarCamada(e).addTo(m)
    camada.bringToBack()
    rotulo()
    if (aberto) montarPainel()
  }
  let espera: ReturnType<typeof setTimeout> | undefined
  const mexeu = () => { clearTimeout(espera); espera = setTimeout(() => { rotulo(); if (aberto) montarPainel() }, 900) }
  window.addEventListener(EVENTO, trocar)
  m.on('moveend', mexeu)
  m.on('unload', () => { vivo = false; clearTimeout(espera); window.removeEventListener(EVENTO, trocar) })
}
