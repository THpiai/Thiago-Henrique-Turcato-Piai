import type { AplicacaoAerea, Operacao } from './tipos'

/** Como o produto chegou à lavoura. Vazio em registros antigos = terrestre. */
export const MODOS_APLICACAO = ['Terrestre', 'Avião', 'Drone'] as const
export type ModoAplicacao = (typeof MODOS_APLICACAO)[number]
/** Operações em que faz sentido perguntar o modo (pulverização e adubação, que inclui foliar e maturador). */
export const TIPOS_COM_MODO = ['Pulverização', 'Adubação']
/** Classes de gota (ASABE S572.1), as mesmas das bulas e catálogos de pontas. */
export const CLASSES_GOTA = ['Muito fina', 'Fina', 'Média', 'Grossa', 'Muito grossa', 'Extremamente grossa'] as const

export const ehAereo = (o?: Pick<Operacao, 'modo_aplicacao'> | null) => o?.modo_aplicacao === 'Avião' || o?.modo_aplicacao === 'Drone'

/** Faixas aceitas (as mesmas da migração 0014). */
export const FAIXAS_AEREO: Record<'altura_m' | 'faixa_m' | 'velocidade_kmh', [number, number, string]> = {
  altura_m: [0.5, 60, 'Altura de voo (m)'],
  faixa_m: [1, 60, 'Faixa de deposição (m)'],
  velocidade_kmh: [1, 400, 'Velocidade (km/h)'],
}
const TEXTOS: (keyof AplicacaoAerea)[] = ['empresa', 'aeronave', 'piloto', 'ponta', 'gota', 'termino']

/** Problema nos parâmetros de voo, em português; null se estiver tudo certo. */
export function problemaAereo(a: unknown): string | null {
  if (a == null) return null
  if (typeof a !== 'object' || Array.isArray(a)) return 'Parâmetros de voo inválidos.'
  if (JSON.stringify(a).length > 1500) return 'Texto muito longo nos parâmetros de voo.'
  const x = a as Record<string, unknown>
  for (const k of Object.keys(x)) {
    if (!(k in FAIXAS_AEREO) && !TEXTOS.includes(k as keyof AplicacaoAerea)) return 'Parâmetros de voo inválidos.'
  }
  for (const [k, [min, max, nome]] of Object.entries(FAIXAS_AEREO)) {
    const v = x[k]
    if (v == null) continue
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${nome}: valor inválido.`
    if (v < min || v > max) return `${nome}: use um valor entre ${min.toLocaleString('pt-BR')} e ${max.toLocaleString('pt-BR')}.`
  }
  for (const k of TEXTOS) {
    const v = x[k]
    if (v != null && (typeof v !== 'string' || v.length > 120)) return 'Texto muito longo nos parâmetros de voo (máximo de 120 caracteres).'
  }
  if (x.gota != null && !(CLASSES_GOTA as readonly string[]).includes(String(x.gota))) return 'Classe de gota inválida.'
  if (x.termino != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.termino))) return 'Hora de término inválida.'
  return null
}

/** Tira campos vazios; devolve null se nada foi preenchido. */
export function limparAereo(a: AplicacaoAerea): AplicacaoAerea | null {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(a)) {
    if (v == null || (typeof v === 'string' && !v.trim()) || (typeof v === 'number' && !Number.isFinite(v))) continue
    out[k] = typeof v === 'string' ? v.trim() : v
  }
  return Object.keys(out).length ? (out as AplicacaoAerea) : null
}

/** Última aplicação feita com a mesma aeronave (prefixo ou modelo), para repetir os parâmetros. */
export function ultimaDaAeronave(ops: Operacao[], aeronave: string, modo?: string): Operacao | undefined {
  const alvo = aeronave.trim().toLowerCase()
  if (!alvo) return undefined
  return ops.filter((o) => !o.excluido_em && ehAereo(o) && (!modo || o.modo_aplicacao === modo)
      && (o.aplicacao_aerea?.aeronave ?? '').trim().toLowerCase() === alvo)
    .sort((a, b) => b.data_hora.localeCompare(a.data_hora))[0]
}

/** Valores já usados num campo (para sugerir enquanto digita). */
export function usadosAntes(ops: Operacao[], campo: 'empresa' | 'aeronave' | 'piloto' | 'ponta', modo?: string): string[] {
  const vistos = new Map<string, string>()
  for (const o of ops) {
    if (o.excluido_em || !ehAereo(o) || (modo && o.modo_aplicacao !== modo)) continue
    const v = o.aplicacao_aerea?.[campo]?.trim()
    if (v && !vistos.has(v.toLowerCase())) vistos.set(v.toLowerCase(), v)
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
/** Linha curta para o histórico: "Avião PR-ABC (Aero X) · 3 m · faixa 15 m · 220 km/h · CP-11TT · gota média". */
export function resumoAereo(o: Pick<Operacao, 'modo_aplicacao' | 'aplicacao_aerea'>): string {
  if (!ehAereo(o)) return ''
  const a = o.aplicacao_aerea ?? {}
  const partes = [
    [o.modo_aplicacao, a.aeronave].filter(Boolean).join(' ') + (a.empresa ? ` (${a.empresa})` : ''),
    a.altura_m != null ? `${n(a.altura_m)} m de altura` : '',
    a.faixa_m != null ? `faixa ${n(a.faixa_m)} m` : '',
    a.velocidade_kmh != null ? `${n(a.velocidade_kmh)} km/h` : '',
    a.ponta ?? '',
    a.gota ? `gota ${a.gota.toLowerCase()}` : '',
    a.termino ? `até ${a.termino}` : '',
  ]
  return partes.filter(Boolean).join(' · ')
}
