import { describe, expect, it } from 'vitest'
import { limparAereo, problemaAereo, resumoAereo, ultimaDaAeronave, usadosAntes } from '../src/lib/aereo'
import { problema } from '../src/lib/validar'
import { classeAtual, classeDoInsumo, situacao } from '../src/lib/problemas'
import type { Campo, Operacao } from '../src/lib/tipos'

const agora = Date.parse('2026-12-01T12:00:00Z')
const op = (p: Partial<Operacao>): Operacao => ({ id: 'o', data_hora: '2026-11-20T10:00:00Z', autor_id: 'a', talhao_id: 't1', tipo: 'Pulverização', ...p })

describe('aplicação aérea', () => {
  it('aceita parâmetros normais e recusa fora da faixa', () => {
    const base = { data_hora: '2026-11-30T10:00:00Z', modo_aplicacao: 'Avião' }
    expect(problema('operacoes', { ...base, aplicacao_aerea: { aeronave: 'PR-ABC', altura_m: 3.5, faixa_m: 18, velocidade_kmh: 220, gota: 'Média', termino: '09:40' } }, agora)).toBeNull()
    expect(problema('operacoes', { ...base, aplicacao_aerea: { altura_m: 300 } }, agora)).toMatch(/Altura/)
    expect(problema('operacoes', { ...base, aplicacao_aerea: { gota: 'Enorme' } }, agora)).toMatch(/gota/)
    expect(problema('operacoes', { ...base, aplicacao_aerea: { termino: '25:00' } }, agora)).toMatch(/término/)
    expect(problema('operacoes', { ...base, aplicacao_aerea: { senha: 'x' } }, agora)).toMatch(/inválidos/)
    expect(problema('operacoes', { ...base, modo_aplicacao: 'Balão' }, agora)).toMatch(/Modo/)
    expect(problemaAereo(null)).toBeNull()
  })
  it('limpa campos vazios', () => {
    expect(limparAereo({ empresa: ' ', aeronave: ' PR-ABC ', altura_m: undefined })).toEqual({ aeronave: 'PR-ABC' })
    expect(limparAereo({ empresa: '' })).toBeNull()
  })
  it('repete a última aplicação da mesma aeronave e sugere o que já foi usado', () => {
    const ops = [
      op({ id: '1', modo_aplicacao: 'Avião', aplicacao_aerea: { aeronave: 'PR-ABC', altura_m: 3 }, data_hora: '2026-11-01T10:00:00Z' }),
      op({ id: '2', modo_aplicacao: 'Avião', aplicacao_aerea: { aeronave: 'pr-abc', altura_m: 4, empresa: 'Aero X' }, data_hora: '2026-11-10T10:00:00Z' }),
      op({ id: '3', modo_aplicacao: 'Drone', aplicacao_aerea: { aeronave: 'T50', empresa: 'Própria' } }),
    ]
    expect(ultimaDaAeronave(ops, 'PR-ABC', 'Avião')?.id).toBe('2')
    expect(ultimaDaAeronave(ops, 'PR-ABC', 'Drone')).toBeUndefined()
    expect(usadosAntes(ops, 'empresa')).toEqual(['Aero X', 'Própria'])
    expect(resumoAereo(ops[1])).toBe('Avião pr-abc (Aero X) · 4 m de altura')
    expect(resumoAereo(op({}))).toBe('')
  })
})

describe('classes de insumo', () => {
  it('nomes antigos viram os novos', () => {
    expect(classeAtual('Adubo')).toBe('Fertilizante de solo')
    expect(classeAtual('Adubo NPK')).toBe('Fertilizante de solo')
    expect(classeAtual('Fertilizante ')).toBe('Fertilizante de solo')
    expect(classeAtual('Fertilizante foliar')).toBe('Fertilizante foliar')
    expect(classeDoInsumo({ nome: 'Ureia', classe: null })).not.toBe('Adubo nitrogenado')
  })
  it('biológico trata praga e doença, foliar não', () => {
    const insumos = [
      { id: 'bio', nome: 'Bacillus X', tipo: 'Defensivo', unidade: 'L', ativo: true, classe: 'Biológico' },
      { id: 'fol', nome: 'Boro', tipo: 'Fertilizante', unidade: 'L', ativo: true, classe: 'Fertilizante foliar' },
    ]
    const praga = { id: 'p', data_hora: '2026-11-01T12:00:00Z', autor_id: 'a', talhao_id: 't1', tipo: 'Praga', status: 'Aberta' } as Campo
    const base = (insumo: string) => ({ operacoes: [op({ id: 'x', data_hora: '2026-11-02T12:00:00Z' })], produtos: [{ id: 'y', operacao_id: 'x', insumo_id: insumo, dose_ha: 1, unidade: 'L' }], insumos })
    expect(situacao(praga, base('bio'), new Date('2026-11-05')).situacao).toBe('em-tratamento')
    expect(situacao(praga, base('fol'), new Date('2026-11-05')).situacao).toBe('aberto')
  })
})
