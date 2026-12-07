// Confere ao vivo as fontes de imagem do mapa nas duas sedes e monta o antes/depois.
// Roda no GitHub Actions (o ambiente de desenvolvimento não alcança os servidores de imagem).
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const SAIDA = process.argv[2] ?? 'saida'
mkdirSync(SAIDA, { recursive: true })
const S2 = 'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer'
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
const META = 'https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2026_r02/MapServer'
const sedes = [
  { nome: 'Flor da Mata', lat: -19.831513, lng: -48.855723 },
  { nome: 'Carlim', lat: -19.984539, lng: -48.802805 },
]
const DIA = 864e5, fim = Math.floor(Date.now() / DIA) * DIA + DIA - 1, ini = fim + 1 - 90 * DIA
const relatorio = { geradoEm: new Date().toISOString(), sedes: [] }
const j = async (u) => { const r = await fetch(u); const t = await r.text(); try { return JSON.parse(t) } catch { return { erro: r.status, texto: t.slice(0, 300) } } }
const baixar = async (u, arq) => { const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(`${SAIDA}/${arq}`, b); return { status: r.status, tipo: r.headers.get('content-type'), bytes: b.length } }

for (const s of sedes) {
  const pt = new URLSearchParams({ geometry: `${s.lng},${s.lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', outFields: '*', returnGeometry: 'false', f: 'json' })
  const esri = {}
  for (const c of [3, 4, 5, 6, 7]) { const r = await j(`${META}/${c}/query?${pt}`); const a = r.features?.[0]?.attributes; if (a) { esri[c] = { SRC_DATE: a.SRC_DATE, SRC_RES: a.SRC_RES, SRC_DESC: a.SRC_DESC }; } }
  const q = new URLSearchParams({ where: 'category = 1', geometry: `${s.lng},${s.lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
    time: `${ini},${fim}`, outFields: 'acquisitiondate,cloudcover,name', returnGeometry: 'false', orderByFields: 'acquisitiondate DESC', resultRecordCount: '60', f: 'json' })
  const cenasR = await j(`${S2}/query?${q}`)
  const cenas = (cenasR.features ?? []).map((f) => ({ data: new Date(f.attributes.acquisitiondate).toISOString().slice(0, 10), nuvem: f.attributes.cloudcover, nome: f.attributes.name }))
  const dx = 0.02, dy = 0.018
  const bbox = `${s.lng - dx},${s.lat - dy},${s.lng + dx},${s.lat + dy}`
  const slug = s.nome.toLowerCase().replace(/\s+/g, '-')
  const esriImg = await baixar(`${ESRI}/export?${new URLSearchParams({ bbox, bboxSR: '4326', imageSR: '3857', size: '900,900', format: 'jpg', f: 'image' })}`, `${slug}-detalhe.jpg`)
  const mos = { mosaicMethod: 'esriMosaicAttribute', sortField: 'acquisitiondate', sortValue: '2100/01/01', ascending: true, where: 'category = 1 AND cloudcover <= 0.2' }
  const exp = (regra) => `${S2}/exportImage?${new URLSearchParams({ bbox, bboxSR: '4326', imageSR: '3857', size: '900,900', format: 'jpgpng', time: `${ini},${fim}`, mosaicRule: JSON.stringify(mos), renderingRule: JSON.stringify({ rasterFunction: regra }), f: 'image' })}`
  const recImg = await baixar(exp('Natural Color'), `${slug}-recente.jpg`)
  const ndviImg = await baixar(exp('NDVI Colormap'), `${slug}-vigor.jpg`)
  const recente = cenas.find((c) => c.nuvem <= 0.2)?.data ?? null
  // Data da cena realmente usada no recorte (a mais nova com pouca nuvem que cobre a caixa).
  relatorio.sedes.push({ ...s, esri, cenas: cenas.slice(0, 12), totalCenas: cenas.length, erroCenas: cenasR.erro ?? cenasR.error ?? null, recente, imagens: { esriImg, recImg, ndviImg }, slug })
}
writeFileSync(`${SAIDA}/relatorio.json`, JSON.stringify(relatorio, null, 2))
console.log(JSON.stringify(relatorio, null, 2))

// Antes/depois lado a lado.
const nav = await chromium.launch()
const pg = await nav.newPage({ viewport: { width: 1860, height: 760 }, deviceScaleFactor: 1 })
const fmt = (d) => d ? d.split('-').reverse().join('/') : '?'
const mes = (n) => n ? `${['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][Number(String(n).slice(4, 6)) - 1]}/${String(n).slice(0, 4)}` : '?'
for (const s of relatorio.sedes) {
  const fina = Object.values(s.esri)[0]
  const b64 = (a) => require('node:fs').readFileSync(`${SAIDA}/${a}`).toString('base64')
  const html = `<html><body style="margin:0;background:#1b1e18;font:600 26px Inter,system-ui,sans-serif;color:#fff">
  <div style="padding:18px 24px;font-size:30px">Sede ${s.nome} · recorte de ~4 × 4 km · talhões e dados do app não mudam, só o fundo</div>
  <div style="display:flex;gap:20px;padding:0 24px">
   <figure style="margin:0"><img src="data:image/jpeg;base64,${b64(s.slug + '-detalhe.jpg')}" width="590"><figcaption style="padding:10px 0">ANTES · Detalhe (Esri) · foto de ${mes(fina?.SRC_DATE)}</figcaption></figure>
   <figure style="margin:0"><img src="data:image/jpeg;base64,${b64(s.slug + '-recente.jpg')}" width="590" style="filter: contrast(1.45) saturate(1.5) brightness(0.92)"><figcaption style="padding:10px 0">DEPOIS · Recente (Sentinel-2) · ${fmt(s.recente)}</figcaption></figure>
   <figure style="margin:0"><img src="data:image/jpeg;base64,${b64(s.slug + '-vigor.jpg')}" width="590"><figcaption style="padding:10px 0">Vigor (NDVI) · ${fmt(s.recente)}</figcaption></figure>
  </div></body></html>`
  await pg.setContent(html)
  await pg.waitForTimeout(300)
  await pg.screenshot({ path: `${SAIDA}/antes-depois-${s.slug}.png`, fullPage: false })
}
await nav.close()
