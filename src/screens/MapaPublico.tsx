import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { supabase } from '../lib/supabase'
import { fundoMapa } from '../lib/fundoMapa'
import { contornoParaPontos, type Ponto, type TalhaoGeo } from '../lib/geo'
import { HEX_CULTURA } from '../lib/opcoes'
import { fmtData, fmtN } from '../lib/formato'

type TalhaoPublico = { nome: string; area_ha: number; contorno: TalhaoGeo['contorno']; cultura: string | null }
type Resposta = { para: string; expira_em: string | null; talhoes: TalhaoPublico[] }
type Estado = { f: 'carregando' } | { f: 'invalido' } | { f: 'erro' } | { f: 'ok'; r: Resposta }

/** Token do link de visualização (#/ver/<64 hex>), ou nulo se o endereço não for um link desses. */
export function tokenDoEndereco(hash = location.hash): string | null {
  const m = hash.match(/^#\/ver\/([0-9a-f]{64})\/?$/)
  return m ? m[1] : null
}

/**
 * Página do cooperado: só o mapa dos talhões, sem login e sem nenhuma outra função.
 * Os dados vêm de uma única função do banco que entrega nome, área, contorno e cultura.
 */
export function MapaPublico({ token }: { token: string }) {
  const [estado, setEstado] = useState<Estado>({ f: 'carregando' })
  const caixa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.title = 'Mapa dos talhões · Flor da Mata'
    void supabase.rpc('mapa_compartilhado', { p_token: token }).then(({ data, error }) => {
      if (error) setEstado({ f: 'erro' })
      else if (!data) setEstado({ f: 'invalido' })
      else setEstado({ f: 'ok', r: data as Resposta })
    })
  }, [token])

  const talhoes = estado.f === 'ok' ? estado.r.talhoes : null
  const resumo = useMemo(() => {
    const porCultura = new Map<string, number>()
    let total = 0
    for (const t of talhoes ?? []) {
      const c = t.cultura ?? 'Sem safra'
      porCultura.set(c, (porCultura.get(c) ?? 0) + Number(t.area_ha))
      total += Number(t.area_ha)
    }
    return { total, porCultura: [...porCultura].sort((a, b) => b[1] - a[1]) }
  }, [talhoes])

  useEffect(() => {
    if (!talhoes || !caixa.current) return
    const m = L.map(caixa.current, { zoomControl: false, attributionControl: false }).setView([-19.9, -48.83], 12)
    fundoMapa(m)
    L.control.zoom({ position: 'topleft' }).addTo(m)
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(m)
    const todos: Ponto[] = []
    for (const t of talhoes) {
      const pts = contornoParaPontos(t.contorno)
      if (pts.length < 3) continue
      const cor = HEX_CULTURA[t.cultura ?? 'Pousio'] ?? '#8a8270'
      const poli = L.polygon(pts, { color: 'rgba(255,255,255,0.8)', weight: 1.5, fillColor: cor, fillOpacity: 0.42 })
      // Texto montado como elementos (não HTML): nome do talhão nunca vira código na página.
      const rot = document.createElement('div')
      const b = document.createElement('b'); b.textContent = t.nome
      const s = document.createElement('span'); s.textContent = `${fmtN(Number(t.area_ha), 1)} ha · ${t.cultura ?? 'sem safra'}`
      rot.append(b, s)
      poli.bindTooltip(rot, { permanent: true, direction: 'center', className: 'rotulo-talhao' })
      poli.addTo(m)
      todos.push(...pts)
    }
    if (todos.length) m.fitBounds(L.latLngBounds(todos), { paddingTopLeft: [30, 30], paddingBottomRight: [30, (document.querySelector('.publico-legenda') as HTMLElement | null)?.offsetHeight ?? 160], maxZoom: 17 })
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(caixa.current)
    return () => { ro.disconnect(); m.remove() }
  }, [talhoes])

  if (estado.f !== 'ok') {
    return (
      <div className="publico-aviso">
        <img src="./icon-192.png" alt="" width={56} height={56} />
        {estado.f === 'carregando' && <p>Abrindo o mapa…</p>}
        {estado.f === 'invalido' && <><h1>Link indisponível</h1><p>Este link de visualização venceu ou foi desativado pelo dono da fazenda.</p></>}
        {estado.f === 'erro' && <><h1>Sem conexão</h1><p>Não foi possível abrir o mapa agora. Confira o sinal e tente de novo.</p><button className="primario" onClick={() => location.reload()}>Tentar de novo</button></>}
      </div>
    )
  }

  const r = estado.r
  return (
    <div className="publico">
      <header className="publico-topo">
        <span className="marca-app"><img src="./icon-192.png" alt="" width={32} height={32} /><span><b>Flor da Mata</b><small>Mapa dos talhões · somente visualização</small></span></span>
      </header>
      <div ref={caixa} className="publico-mapa" data-testid="mapa-publico" />
      <aside className="publico-legenda">
        <b>{r.talhoes.length} talhões · {fmtN(resumo.total, 1)} ha</b>
        <ul>
          {resumo.porCultura.map(([c, ha]) => (
            <li key={c}><i style={{ background: HEX_CULTURA[c === 'Sem safra' ? 'Pousio' : c] ?? '#8a8270' }} />{c} · {fmtN(ha, 1)} ha</li>
          ))}
        </ul>
        <small>Compartilhado com {r.para}{r.expira_em ? ` · válido até ${fmtData(r.expira_em.slice(0, 10))}` : ''}</small>
      </aside>
    </div>
  )
}
