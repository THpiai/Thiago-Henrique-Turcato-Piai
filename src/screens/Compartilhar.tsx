import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useSessao } from '../lib/hooks'
import { fmtData, fmtDataHora } from '../lib/formato'
import { Aviso, Escolha, Rotulo } from '../components/ui'

type Link = { id: string; token: string; para: string; expira_em: string | null; revogado_em: string | null; acessos: number; ultimo_acesso: string | null; created_at: string }

const VALIDADES = ['7 dias', '30 dias', '90 dias', 'Sem prazo'] as const
const DIAS: Record<(typeof VALIDADES)[number], number | null> = { '7 dias': 7, '30 dias': 30, '90 dias': 90, 'Sem prazo': null }

/** Endereço que o cooperado abre: o app publicado + #/ver/<token>. */
export const enderecoDoLink = (token: string) => `${location.origin}${location.pathname}#/ver/${token}`

const situacao = (l: Link) =>
  l.revogado_em ? 'desativado' : l.expira_em && new Date(l.expira_em) <= new Date() ? 'vencido' : 'ativo'

/** Mais › Compartilhar mapa: o dono cria, copia e desativa links só de leitura do mapa. */
export function CompartilharMapa({ voltar }: { voltar: () => void }) {
  const { dono } = useSessao()
  const [links, setLinks] = useState<Link[] | null>(null)
  const [erro, setErro] = useState('')
  const [para, setPara] = useState('')
  const [validade, setValidade] = useState<(typeof VALIDADES)[number]>('30 dias')
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('mapa_links').select('*').order('created_at', { ascending: false })
    if (error) setErro(navigator.onLine ? 'Não foi possível carregar os links.' : 'Sem sinal: os links só aparecem com internet.')
    else { setErro(''); setLinks(data as Link[]) }
  }, [])
  useEffect(() => { if (dono) void carregar() }, [dono, carregar])

  async function criar(e: FormEvent) {
    e.preventDefault()
    const nome = para.trim()
    if (!nome || ocupado) return
    setOcupado(true)
    const dias = DIAS[validade]
    const expira_em = dias ? new Date(Date.now() + dias * 864e5).toISOString() : null
    const { data, error } = await supabase.from('mapa_links').insert({ para: nome.slice(0, 80), expira_em }).select().single()
    setOcupado(false)
    if (error) return setErro(navigator.onLine ? 'Não foi possível criar o link.' : 'Sem sinal: criar link precisa de internet.')
    setPara('')
    setLinks((ls) => [data as Link, ...(ls ?? [])])
    void entregar(data as Link)
  }

  async function entregar(l: Link) {
    const url = enderecoDoLink(l.token)
    if (navigator.share) {
      try { await navigator.share({ title: 'Mapa dos talhões · Flor da Mata', text: 'Mapa dos talhões da Flor da Mata (somente visualização):', url }); return } catch { /* cancelou: copia */ }
    }
    try { await navigator.clipboard.writeText(url); setCopiado(l.id) } catch { prompt('Copie o link:', url) }
  }

  async function desativar(l: Link) {
    if (!confirm(`Desativar o link de ${l.para}? Ele para de abrir na hora.`)) return
    const { error } = await supabase.from('mapa_links').update({ revogado_em: new Date().toISOString() }).eq('id', l.id)
    if (error) return setErro('Não foi possível desativar. Confira o sinal.')
    void carregar()
  }

  if (!dono) return <div className="tela"><button className="voltar" onClick={voltar}>‹ Mais</button><Aviso>Só o dono compartilha o mapa.</Aviso></div>

  return (
    <div className="tela">
      <button className="voltar" onClick={voltar}>‹ Mais</button>
      <h1>Compartilhar mapa</h1>
      <Aviso>Quem recebe o link vê só o mapa dos talhões (nome, área e cultura), sem entrar no app, sem registrar nada e sem ver custos, operações, estoque ou equipe. Você desativa quando quiser.</Aviso>
      <form className="cartao" onSubmit={(e) => void criar(e)}>
        <Rotulo t="Para quem"><input value={para} onChange={(e) => setPara(e.target.value)} placeholder="Ex.: João (cooperado)" maxLength={80} required /></Rotulo>
        <Escolha t="Validade" opcoes={VALIDADES} valor={validade} muda={setValidade} />
        <button className="primario" disabled={ocupado || !para.trim()}>{ocupado ? 'Criando…' : 'Criar link e compartilhar'}</button>
      </form>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      {links && links.length > 0 && (
        <ul className="lista">
          {links.map((l) => {
            const s = situacao(l)
            return (
              <li key={l.id} className={s === 'ativo' ? '' : 'mudo'}>
                <b>{l.para}</b>
                <small>
                  {s === 'ativo' ? (l.expira_em ? `Ativo até ${fmtData(l.expira_em)}` : 'Ativo, sem prazo') : s === 'vencido' ? 'Vencido' : 'Desativado'}
                  {` · criado ${fmtData(l.created_at)} · aberto ${l.acessos}×`}{l.ultimo_acesso ? ` (último ${fmtDataHora(l.ultimo_acesso)})` : ''}
                </small>
                {s === 'ativo' && (
                  <span className="acoes">
                    <button className="mini" onClick={() => void entregar(l)}>{copiado === l.id ? 'Copiado ✓' : 'Enviar link'}</button>
                    <button className="mini" onClick={() => void desativar(l)}>Desativar</button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {links && links.length === 0 && <p className="mudo">Nenhum link criado ainda.</p>}
    </div>
  )
}
