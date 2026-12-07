import { describe, expect, it } from 'vitest'
import { cenasPorDia, intervalo, urlS2 } from '../src/lib/fundo'

const agora = Date.parse('2026-12-07T15:00:00Z')

describe('fundo do mapa (Sentinel-2)', () => {
  it('mais recente = últimos 90 dias até o fim de hoje (UTC)', () => {
    const [ini, fim] = intervalo(null, agora)
    expect(new Date(fim + 1).toISOString()).toBe('2026-12-08T00:00:00.000Z')
    expect(new Date(ini).toISOString()).toBe('2026-09-09T00:00:00.000Z')
  })
  it('data escolhida = só aquele dia', () => {
    const [ini, fim] = intervalo('2026-11-28', agora)
    expect(new Date(ini).toISOString()).toBe('2026-11-28T00:00:00.000Z')
    expect(fim - ini).toBe(864e5 - 1)
  })
  it('ladrilho vira exportImage com caixa em Web Mercator e regra certa', () => {
    const u = new URL(urlS2(0, 0, 0, 'vigor', null, agora))
    expect(u.origin + u.pathname).toBe('https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer/exportImage')
    expect(u.searchParams.get('bbox')).toBe('-20037508.34,-20037508.34,20037508.34,20037508.34')
    expect(JSON.parse(u.searchParams.get('renderingRule')!).rasterFunction).toBe('NDVI Colormap')
    const mos = JSON.parse(u.searchParams.get('mosaicRule')!)
    expect(mos.where).toContain('cloudcover <= 0.2')
    expect(mos.sortField).toBe('acquisitiondate')
    expect(u.searchParams.get('f')).toBe('image')
    const u2 = new URL(urlS2(15, 11316, 18200, 'recente', '2026-11-28', agora))
    expect(JSON.parse(u2.searchParams.get('mosaicRule')!).where).toBe('category = 1')
    expect(JSON.parse(u2.searchParams.get('renderingRule')!).rasterFunction).toBe('Natural Color')
  })
  it('cenas: uma por dia, menor nuvem, mais nova primeiro', () => {
    const d = (s: string) => Date.parse(s)
    expect(cenasPorDia([
      { attributes: { acquisitiondate: d('2026-11-23T13:20:00Z'), cloudcover: 0.5 } },
      { attributes: { acquisitiondate: d('2026-11-28T13:20:00Z'), cloudcover: 0.3 } },
      { attributes: { acquisitiondate: d('2026-11-28T13:21:00Z'), cloudcover: 0.05 } },
      { attributes: {} },
    ])).toEqual([{ data: '2026-11-28', nuvem: 0.05 }, { data: '2026-11-23', nuvem: 0.5 }])
  })
})
